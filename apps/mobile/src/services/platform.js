import * as SecureStore from 'expo-secure-store';
import { Directory, File, Paths } from 'expo-file-system';
import { Alert, AppState } from 'react-native';
import { ApiError, ApiRoute, buildApiUrl as apiBuildUrl, createApiClient, createCloudComAiApi } from '@cloudcomai/api-client';
import { createAuthSessionManager } from '@cloudcomai/auth';
import { attachmentPreviewExtension, buildApiUrl, normalizeUploadAsset } from '../utils/media';
import { APP_BRAND } from '../utils/brand';

const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
if (!configuredApiBaseUrl) throw new Error('EXPO_PUBLIC_API_BASE_URL is required. Configure it in the local .env file or selected EAS environment.');
export const API_BASE_URL = configuredApiBaseUrl.replace(/\/+$/, '');
const secureStorage = { getItem:key=>SecureStore.getItemAsync(key), setItem:(key,value)=>SecureStore.setItemAsync(key,value), removeItem:key=>SecureStore.deleteItemAsync(key) };
const authSessionManager = createAuthSessionManager({ storage: secureStorage });
const rememberedDeviceStorageKey = 'cloudcomai.rememberedDeviceToken';
export const getRememberedDeviceToken = () => SecureStore.getItemAsync(rememberedDeviceStorageKey);
export const saveRememberedDeviceToken = value => (typeof value === 'string' && value.length >= 32 && value.length <= 200) ? SecureStore.setItemAsync(rememberedDeviceStorageKey, value) : Promise.resolve();
export const clearRememberedDeviceToken = () => SecureStore.deleteItemAsync(rememberedDeviceStorageKey);
const sessionExpirationListeners = new Set();
const restorePromptedEmails = new Set();
let presenceTimer = null; let presenceInFlight = false; let appState = AppState.currentState || 'active'; let appStateSubscription = null;
let activeAttachmentUploadCancel = null;
export const cancelActiveAttachmentUpload = () => { if (typeof activeAttachmentUploadCancel === 'function') { activeAttachmentUploadCancel(); return true; } return false; };
export const subscribeToSessionExpiration = listener => { sessionExpirationListeners.add(listener); return ()=>sessionExpirationListeners.delete(listener); };
const stopPresenceHeartbeat=()=>{if(presenceTimer!==null)clearInterval(presenceTimer);presenceTimer=null;};
const expireSession=async()=>{stopPresenceHeartbeat();await authSessionManager.clearSession();for(const listener of sessionExpirationListeners)listener();};
export const apiClient=createApiClient({baseUrl:API_BASE_URL,tokenProvider:()=>authSessionManager.getToken(),onUnauthorized:expireSession});
const offerBackupRestore=async session=>{const email=String(session?.user?.email||'').trim().toLowerCase();if(!session?.token||!email||restorePromptedEmails.has(email))return;restorePromptedEmails.add(email);try{const response=await apiClient.get(ApiRoute.ACCOUNT_BACKUP,{auth:true,query:{status:'1'},headers:{Authorization:`Bearer ${session.token}`}});const backup=response?.data?.backup;if(!backup?.restore_available||session.token!==await authSessionManager.getToken())return;Alert.alert('Cloud backup found',`A ${APP_BRAND.name} backup is available for ${email}. Restore it on this device?`,[{text:'Skip',style:'cancel'},{text:'Restore',onPress:async()=>{try{if(session.token!==await authSessionManager.getToken())return;const restored=await apiClient.post(ApiRoute.ACCOUNT_BACKUP,{action:'restore'},{auth:true,headers:{Authorization:`Bearer ${session.token}`}});Alert.alert('Restore completed',`${restored?.data?.restore?.chats||0} chats and ${restored?.data?.restore?.messages||0} messages restored.`);}catch(error){Alert.alert('Restore failed',error?.message||'Unable to restore the cloud backup.');}}}]);}catch{}}
const sendPresenceHeartbeat=async()=>{if(appState!=='active'||presenceInFlight||!(await authSessionManager.getToken()))return;presenceInFlight=true;try{await apiClient.post(ApiRoute.HEARTBEAT,{}, {auth:true});}catch{}finally{presenceInFlight=false;}};
const startPresenceHeartbeat=()=>{if(presenceTimer!==null)return;sendPresenceHeartbeat();presenceTimer=setInterval(sendPresenceHeartbeat,30000);};
const bindPresenceAppState=()=>{if(appStateSubscription)return;appStateSubscription=AppState.addEventListener('change',nextState=>{appState=nextState;if(nextState==='active'){startPresenceHeartbeat();}else{stopPresenceHeartbeat();}});};
bindPresenceAppState();
export const sessionManager={getToken:()=>authSessionManager.getToken(),getSession:async()=>{const session=await authSessionManager.getSession();if(session?.token&&appState==='active')startPresenceHeartbeat();return session;},setSession:async session=>{const result=await authSessionManager.setSession(session);if(session?.token&&appState==='active')startPresenceHeartbeat();else stopPresenceHeartbeat();if(session?.token)void offerBackupRestore(session);return result;},clearSession:async()=>{stopPresenceHeartbeat();return authSessionManager.clearSession();}};
export const platformApi=createCloudComAiApi(apiClient);
const parseUploadResult=async(result,requestToken)=>{let data=null;try{data=result.body?JSON.parse(result.body):null;}catch{if(result.status>=200&&result.status<300)throw new ApiError('The server returned an invalid upload response.',{status:result.status});}if(result.status===401&&requestToken===await sessionManager.getToken())await expireSession();if(result.status<200||result.status>=300)throw new ApiError(data?.error||data?.message||`Upload failed with status ${result.status}`,{status:result.status,code:data?.code||null,details:data});return{data,status:result.status,headers:result.headers};};
const isNativeFileUri = uri => /^(content|file):\/\//i.test(String(uri || ''));
const appendNativeFilePart = (form,fieldName,asset) => {const normalized=normalizeUploadAsset(asset,{fallbackName:'attachment'});if(isNativeFileUri(normalized.uri)){form.append(fieldName,{uri:normalized.uri,name:normalized.name,type:normalized.mimeType});return true;}return false;};
const appendExpoFilePart = (form,fieldName,asset) => {const normalized=normalizeUploadAsset(asset,{fallbackName:'attachment'});if(!isNativeFileUri(normalized.uri))return false;const file=new File(normalized.uri);if(!file.exists)return false;form.append(fieldName,file);return true;};
export async function createMobileMultipartBody(asset,{fieldName='file',parameters={},extraFiles={},multipartPartMode='native'}={},FormDataCtor=globalThis.FormData){if(typeof FormDataCtor!=='function')throw new ApiError('Multipart upload is unavailable on this device.');const normalized=normalizeUploadAsset(asset,{fallbackName:'attachment'});const form=new FormDataCtor();const appendFilePart=multipartPartMode==='expo-file'?appendExpoFilePart:appendNativeFilePart;if(!appendFilePart(form,fieldName,normalized)){const response=await fetch(normalized.uri);if(!response.ok)throw new ApiError(`Unable to read the selected file (status ${response.status}).`);const blob=await response.blob();const typedBlob=blob.type===normalized.mimeType?blob:blob.slice(0,blob.size,normalized.mimeType);form.append(fieldName,typedBlob,normalized.name);}for(const[key,value]of Object.entries(extraFiles)){const values=Array.isArray(value)?value:[value];for(const entry of values){const file=normalizeUploadAsset(entry.asset||entry,{fallbackName:entry.fallbackName||key,fallbackMime:entry.fallbackMime||'application/octet-stream'});if(!appendFilePart(form,key,file)){const fileResponse=await fetch(file.uri);if(!fileResponse.ok)throw new ApiError(`Unable to read the selected ${key}.`);const fileBlob=await fileResponse.blob();form.append(key,fileBlob.type===file.mimeType?fileBlob:fileBlob.slice(0,fileBlob.size,file.mimeType),file.name);}}}for(const[key,value]of Object.entries(parameters)){if(value!==undefined&&value!==null)form.append(key,String(value));}return form;}
export async function uploadMobileFile(route,asset,{fieldName='file',parameters={},extraFiles={},fallbackName='upload',fallbackMime='application/octet-stream',maxBytes=60*1024*1024,maxBatchBytes=60*1024*1024,multipartPartMode='native',onProgress,onCancelAvailable}={}){const allAssets=[asset,...Object.values(extraFiles).flatMap(value=>Array.isArray(value)?value:[value])];let totalBytes=0;for(const entry of allAssets){const item=normalizeUploadAsset(entry?.asset||entry,{fallbackName:entry?.fallbackName||fallbackName,fallbackMime:entry?.fallbackMime||fallbackMime});let itemFile=null;try{itemFile=new File(item.uri);}catch{}if(itemFile&&!itemFile.exists&&!isNativeFileUri(item.uri))throw new ApiError('A selected file is no longer available. Please choose it again.');const reportedSize=Number(item.size||0);const localSize=Number(itemFile?.size||0);const itemSize=Math.max(reportedSize,localSize);if(!Number.isFinite(itemSize)||itemSize<=0)throw new ApiError('A selected file is empty or its size could not be determined. Please choose it again.');if(itemSize>maxBytes)throw new ApiError(`Each attachment must be ${Math.floor(maxBytes/1024/1024)} MB or smaller.`);totalBytes+=itemSize;if(totalBytes>maxBatchBytes)throw new ApiError(`Selected files total ${(totalBytes/1048576).toFixed(2)} MB. Choose no more than ${Math.floor(maxBatchBytes/1048576)} MB across all files at a time.`);}const normalized=normalizeUploadAsset(asset,{fallbackName,fallbackMime});const token=await sessionManager.getToken();const formData=await createMobileMultipartBody(normalized,{fieldName,parameters:{...parameters,original_filename:parameters.original_filename||normalized.name},extraFiles,multipartPartMode});if(typeof onProgress!=='function'){const response=await fetch(buildApiUrl(API_BASE_URL,route),{method:'POST',headers:token?{Authorization:`Bearer ${token}`}:{},body:formData});const body=await response.text();return parseUploadResult({status:response.status,body,headers:Object.fromEntries(response.headers.entries())},token);}let result;try{result=await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();let cancelled=false;const cancel=()=>{if(cancelled)return;cancelled=true;xhr.abort();};xhr.open('POST',buildApiUrl(API_BASE_URL,route));if(token)xhr.setRequestHeader('Authorization',`Bearer ${token}`);xhr.upload.onprogress=event=>{if(!cancelled&&event.lengthComputable)onProgress(Math.min(1,event.loaded/event.total));};xhr.onload=()=>{if(!cancelled)resolve({status:xhr.status,body:xhr.responseText,headers:{}});};xhr.onerror=()=>{if(cancelled)return;reject(new ApiError('The media upload server closed the connection before responding. Your internet may be working; this can happen when the hosting server or proxy rejects a large request. Confirm the API host is reachable and that PHP plus the web server allow at least 60 MB request bodies. Retry on a stable connection.'));};xhr.ontimeout=()=>{if(cancelled)return;reject(new ApiError('The media upload timed out after 10 minutes. Check the connection and server upload limits, then retry.'));};xhr.onabort=()=>{if(cancelled)reject(new ApiError('The media upload was cancelled.',{code:'UPLOAD_CANCELLED'}));else reject(new ApiError('The media upload was cancelled.'));};xhr.timeout=600000;activeAttachmentUploadCancel=cancel;onCancelAvailable?.(cancel);xhr.send(formData);});}finally{activeAttachmentUploadCancel=null;onCancelAvailable?.(null);}return parseUploadResult(result,token);}
export const uploadAttachmentAsset=(asset,parameters={})=>{const{onProgress,onCancelAvailable,extraFiles,multipartPartMode='expo-file',...formParameters}=parameters;return uploadMobileFile(ApiRoute.UPLOAD_ATTACHMENT,asset,{fieldName:'file',fallbackName:'attachment',parameters:{...formParameters,original_filename:normalizeUploadAsset(asset,{fallbackName:'attachment'}).name},multipartPartMode,onProgress,onCancelAvailable,extraFiles});};
export const uploadAttachmentAssets = (assets, parameters = {}) => {
  if (!Array.isArray(assets) || assets.length < 1 || assets.length > 10) throw new ApiError('Select between 1 and 10 attachments.');
  let totalBytes = 0;
  for (const asset of assets) {
    const normalized = normalizeUploadAsset(asset, { fallbackName: 'attachment' });
    const size = Number(normalized.size || 0);
    if (size <= 0) throw new ApiError('A selected media file is empty or its size could not be determined.');
    if (size > 60 * 1024 * 1024) throw new ApiError('An attachment cannot exceed 60 MB.');
    totalBytes += size;
    if (totalBytes > 60 * 1024 * 1024) throw new ApiError('Select no more than 60 MB total across all files at a time.');
    if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|quicktime|webm|3gpp)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|vnd\.ms-(excel|powerpoint))|text\/(plain|csv))$/i.test(normalized.mimeType)) throw new ApiError('This file type is not supported for chat attachments.');
  }
  const { onProgress, onCancelAvailable, multipartPartMode = 'native', ...formParameters } = parameters;
  return uploadMobileFile(ApiRoute.UPLOAD_ATTACHMENT, assets[0], { fieldName: 'files[]', fallbackName: 'media', parameters: formParameters, extraFiles: { 'files[]': assets.slice(1) }, multipartPartMode, onProgress, onCancelAvailable });
};
export const uploadMediaAsset=(asset,parameters={})=>uploadMobileFile(ApiRoute.MEDIA_UPLOAD,asset,{fieldName:'image',fallbackName:'profile.jpg',fallbackMime:'image/jpeg',maxBytes:12*1024*1024,multipartPartMode:'expo-file',parameters});
const CREATOR_MEDIA_DOWNLOAD_TIMEOUT_MS = 20000;
const CREATOR_MEDIA_MAX_ATTEMPTS = 3;

function isSupportedCreatorImage(bytes, mimeType) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return false;
  const starts = (...values) => values.every((value, index) => bytes[index] === value);
  if (mimeType === 'image/jpeg') return starts(0xff, 0xd8, 0xff);
  if (mimeType === 'image/png') return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mimeType === 'image/webp') return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return false;
}

export async function downloadCreatorClicksMedia(postId, filename, { refresh = false } = {}) {
  const id = Number(postId);
  const name = String(filename || '');
  if (!Number.isSafeInteger(id) || id <= 0 || !/^[a-f0-9]{32}\\.(jpg|png|webp)$/i.test(name)) {
    throw new ApiError('Creator Clicks image reference is invalid.');
  }
  const token = await sessionManager.getToken();
  if (!token) throw new ApiError('Authentication is required to view this image.', { status: 401 });
  const directory = new Directory(Paths.cache, 'cloudcomai-creator-clicks-media');
  directory.create({ intermediates: true, idempotent: true });
  const file = new File(directory, id + '-' + name);
  const mimeForName = /\\.png$/i.test(name) ? 'image/png' : /\\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg';
  if (refresh && file.exists) file.delete();
  if (file.exists && Number(file.size || 0) > 0) {
    try {
      if (isSupportedCreatorImage(await file.bytes(), mimeForName)) return file;
    } catch { /* Discard corrupt cache entries and re-fetch from the authorized endpoint. */ }
    try { file.delete(); } catch {}
  }

  let lastError;
  for (let attempt = 0; attempt < CREATOR_MEDIA_MAX_ATTEMPTS; attempt += 1) {
    let timeoutId;
    try {
      const download = File.downloadFileAsync(
        buildApiUrl(API_BASE_URL, 'v1/creator-clicks/media', { post_id: id, file: name }),
        file,
        { headers: { Authorization: `Bearer ${token}` }, idempotent: true }
      );
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new ApiError('Image download timed out. Please check your connection and retry.')), CREATOR_MEDIA_DOWNLOAD_TIMEOUT_MS);
      });
      const downloaded = await Promise.race([download, timeout]);
      const bytes = await downloaded.bytes();
      if (!isSupportedCreatorImage(bytes, mimeForName)) {
        throw new ApiError('The media server did not return a valid image. The image may be unavailable or access may have expired.');
      }
      if (!downloaded.exists || Number(downloaded.size || 0) <= 0) {
        throw new ApiError('The downloaded broadcast image could not be saved to the device cache.');
      }
      return downloaded;
    } catch (error) {
      lastError = error;
      try { if (file.exists) file.delete(); } catch {}
      const status = Number(error?.status || 0);
      if (status && status !== 429 && status < 500) break;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    if (attempt < CREATOR_MEDIA_MAX_ATTEMPTS - 1) {
      await new Promise(resolve => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  throw lastError || new ApiError('Unable to download this broadcast image.');
}
export async function downloadAttachmentPreview(attachment,{download=false}={}){if(!attachment?.id)throw new ApiError('Attachment preview is unavailable.');const token=await sessionManager.getToken();if(!token)throw new ApiError('Authentication is required to access this attachment.',{status:401});const directory=new Directory(Paths.cache,download?'cloudcomai-attachment-downloads':'cloudcomai-attachment-previews');directory.create({intermediates:true,idempotent:true});const version=String(attachment.updated_at||attachment.created_at||attachment.file_size||'1').replace(/[^a-z0-9._-]/gi,'_');const extension=attachmentPreviewExtension(attachment);const file=new File(directory,`${Number(attachment.id)}-${version}.${extension}`);if(file.exists&&Number(file.size||0)>0)return file;try{return await File.downloadFileAsync(buildApiUrl(API_BASE_URL,ApiRoute.ATTACHMENT,{id:attachment.id,...(!download?{preview:1}:{})}),file,{headers:{Authorization:`Bearer ${token}`}});}catch(error){if(file.exists){try{file.delete();}catch{}}throw error;}}
export async function downloadVideoThumbnail(attachment){if(!attachment?.id)throw new ApiError('Video thumbnail is unavailable.');const token=await sessionManager.getToken();if(!token)throw new ApiError('Authentication is required to preview this video.',{status:401});const directory=new Directory(Paths.cache,'cloudcomai-video-thumbnails');directory.create({intermediates:true,idempotent:true});const file=new File(directory,`${Number(attachment.id)}.jpg`);try{return await File.downloadFileAsync(buildApiUrl(API_BASE_URL,ApiRoute.ATTACHMENT,{id:attachment.id,thumbnail:1}),file,{headers:{Authorization:`Bearer ${token}`}});}catch(error){if(file.exists){try{file.delete();}catch{}}throw error;}}
export const mediaUrl=(type,id,version='')=>{const base=buildApiUrl(API_BASE_URL,ApiRoute.MEDIA||'v1/media',{type,id});return version===''||version===null||version===undefined?base:`${base}&v=${encodeURIComponent(String(version))}`;};