<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../lib/bootstrap.php';

function cc_worker_queue_manifest(PDO $pdo, int $brandId, int $creatorId, ?string $manifest): void {
    if (!$manifest) return;
    $decoded=json_decode($manifest,true); if(!is_array($decoded))return;
    $items=$decoded['files']??$decoded; if(!is_array($items))return;
    foreach($items as $item){
        $filename=is_string($item)?$item:(is_array($item)?(string)($item['filename']??''):'');
        if($filename===''||basename($filename)!==$filename||!preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/',$filename))continue;
        $pdo->prepare('INSERT IGNORE INTO creator_clicks_media_cleanup(brand_id,creator_id,filename,status,created_at) VALUES(?,?,?,"pending",UTC_TIMESTAMP())')->execute([$brandId,$creatorId,$filename]);
    }
}
$summary=[];
foreach(configured_brands() as $brandKey=>$definition){
    if(!filter_var($definition['enabled']??false,FILTER_VALIDATE_BOOLEAN))continue;
    set_cli_brand_context((string)$brandKey);
    $pdo=db();$brandId=current_brand_id();$batchSize=100;$channelsPurged=0;$deleted=0;$orphaned=0;
    $expiredChannels=$pdo->prepare('SELECT user_id FROM creator_clicks_profiles WHERE brand_id=? AND channel_deleted_at IS NOT NULL AND channel_delete_expires_at IS NOT NULL AND channel_delete_expires_at<=UTC_TIMESTAMP() AND channel_purged_at IS NULL ORDER BY channel_delete_expires_at,user_id LIMIT '.$batchSize);
    $expiredChannels->execute([$brandId]);
    foreach($expiredChannels->fetchAll(PDO::FETCH_COLUMN) as $expiredUserId){
        $ownerId=(int)$expiredUserId;$pdo->beginTransaction();
        try{
            $lock=$pdo->prepare('SELECT user_id,channel_deleted_at,channel_delete_expires_at,(channel_delete_expires_at<=UTC_TIMESTAMP()) AS is_expired,channel_purged_at,avatar_path,channel_avatar_path,background_path FROM creator_clicks_profiles WHERE brand_id=? AND user_id=? FOR UPDATE');
            $lock->execute([$brandId,$ownerId]);$channel=$lock->fetch();
            if($channel&&$channel['channel_deleted_at']!==null&&$channel['channel_delete_expires_at']!==null&&(int)$channel['is_expired']===1&&$channel['channel_purged_at']===null){
                cc_worker_queue_manifest($pdo,$brandId,$ownerId,json_encode(['files'=>array_values(array_filter([$channel['avatar_path']??null,$channel['channel_avatar_path']??null,$channel['background_path']??null]))]));
                $posts=$pdo->prepare('SELECT id,media_manifest FROM creator_clicks_posts WHERE brand_id=? AND creator_id=?');$posts->execute([$brandId,$ownerId]);
                foreach($posts->fetchAll() as $post){
                    cc_worker_queue_manifest($pdo,$brandId,$ownerId,$post['media_manifest']??null);
                    foreach(['creator_clicks_reactions','creator_clicks_post_views','creator_clicks_reports'] as $table)$pdo->prepare('DELETE FROM '.$table.' WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                    $pdo->prepare('DELETE FROM creator_clicks_comment_reports WHERE brand_id=? AND comment_id IN (SELECT id FROM creator_clicks_comments WHERE brand_id=? AND post_id=?)')->execute([$brandId,$brandId,(int)$post['id']]);
                    $pdo->prepare('DELETE FROM creator_clicks_comments WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                    $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                }
                $pdo->prepare('DELETE FROM creator_clicks_posts WHERE brand_id=? AND creator_id=?')->execute([$brandId,$ownerId]);
                $pdo->prepare('DELETE FROM creator_clicks_follows WHERE brand_id=? AND (creator_id=? OR follower_id=?)')->execute([$brandId,$ownerId,$ownerId]);
                $pdo->prepare('DELETE FROM creator_clicks_follow_requests WHERE brand_id=? AND (creator_id=? OR follower_id=?)')->execute([$brandId,$ownerId,$ownerId]);
                $pdo->prepare('UPDATE creator_clicks_profiles SET channel_name="",bio="",category="Creator",avatar_path=NULL,channel_avatar_path=NULL,background_path=NULL,channel_purged_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP() WHERE brand_id=? AND user_id=? AND channel_deleted_at IS NOT NULL')->execute([$brandId,$ownerId]);
                $channelsPurged++;
            }
            $pdo->commit();
        }catch(Throwable $error){if($pdo->inTransaction())$pdo->rollBack();error_log('Creator Clicks channel cleanup failure for brand '.$brandKey.' user '.$ownerId.': '.$error->getMessage());}
    }
    $expired=$pdo->prepare('SELECT id,creator_id,media_manifest FROM creator_clicks_posts WHERE brand_id=? AND expires_at<=UTC_TIMESTAMP() AND deleted_at IS NULL ORDER BY expires_at,id LIMIT '.$batchSize);
    $expired->execute([$brandId]);$expiredRows=$expired->fetchAll();
    foreach($expiredRows as $post){
        $pdo->beginTransaction();
        try{
            $lock=$pdo->prepare('SELECT id,media_manifest FROM creator_clicks_posts WHERE brand_id=? AND id=? AND expires_at<=UTC_TIMESTAMP() AND deleted_at IS NULL FOR UPDATE');
            $lock->execute([$brandId,(int)$post['id']]);$current=$lock->fetch();
            if($current){
                cc_worker_queue_manifest($pdo,$brandId,(int)$post['creator_id'],$current['media_manifest']??null);
                foreach(['creator_clicks_reactions','creator_clicks_post_views','creator_clicks_reports'] as $table)$pdo->prepare('DELETE FROM '.$table.' WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                $pdo->prepare('DELETE FROM creator_clicks_comment_reports WHERE brand_id=? AND comment_id IN (SELECT id FROM creator_clicks_comments WHERE brand_id=? AND post_id=?)')->execute([$brandId,$brandId,(int)$post['id']]);
                $pdo->prepare('DELETE FROM creator_clicks_comments WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                $pdo->prepare('DELETE FROM creator_clicks_saved_posts WHERE brand_id=? AND post_id=?')->execute([$brandId,(int)$post['id']]);
                $pdo->prepare('DELETE FROM creator_clicks_posts WHERE brand_id=? AND id=?')->execute([$brandId,(int)$post['id']]);
            }
            $pdo->commit();
        }catch(Throwable $error){if($pdo->inTransaction())$pdo->rollBack();error_log('Creator Clicks retention failure for brand '.$brandKey.' post '.(int)$post['id'].': '.$error->getMessage());}
    }
    $items=$pdo->prepare('SELECT id,creator_id,filename FROM creator_clicks_media_cleanup WHERE brand_id=? AND status IN ("pending","failed") AND attempts<8 ORDER BY id LIMIT '.$batchSize);
    $items->execute([$brandId]);
    foreach($items->fetchAll() as $item){
        $id=(int)$item['id'];$creatorId=(int)$item['creator_id'];$filename=(string)$item['filename'];
        if($filename===''||basename($filename)!==$filename||!preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/',$filename)){
            $pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="failed",attempts=attempts+1,last_error="Invalid stored filename" WHERE brand_id=? AND id=?')->execute([$brandId,$id]);continue;
        }
        $referenced=$pdo->prepare('SELECT 1 FROM creator_clicks_posts WHERE brand_id=? AND creator_id=? AND deleted_at IS NULL AND JSON_SEARCH(media_manifest,"one",?) IS NOT NULL LIMIT 1');
        $referenced->execute([$brandId,$creatorId,$filename]);
        $profileReference=$pdo->prepare('SELECT 1 FROM creator_clicks_profiles WHERE brand_id=? AND user_id=? AND (avatar_path=? OR channel_avatar_path=? OR background_path=?) LIMIT 1');
        $profileReference->execute([$brandId,$creatorId,$filename,$filename,$filename]);
        if($referenced->fetchColumn()||$profileReference->fetchColumn()){
            $pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="failed",attempts=0,last_error="Retained: media is still referenced" WHERE brand_id=? AND id=?')->execute([$brandId,$id]);continue;
        }
        $base=realpath(__DIR__.'/../uploads/creator-clicks/brand-'.$brandId);
        if($base===false){$pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="failed",attempts=attempts+1,last_error="Creator Clicks media directory is unavailable" WHERE brand_id=? AND id=?')->execute([$brandId,$id]);continue;}
        $creatorDir=realpath($base.DIRECTORY_SEPARATOR.$creatorId);$target=$creatorDir!==false?$creatorDir.DIRECTORY_SEPARATOR.$filename:'';
        if($creatorDir===false||!str_starts_with($creatorDir,$base.DIRECTORY_SEPARATOR)||!is_file($target)){
            $pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="deleted",processed_at=UTC_TIMESTAMP() WHERE brand_id=? AND id=?')->execute([$brandId,$id]);continue;
        }
        if(@unlink($target)){$pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="deleted",processed_at=UTC_TIMESTAMP(),last_error=NULL WHERE brand_id=? AND id=?')->execute([$brandId,$id]);$deleted++;}
        else $pdo->prepare('UPDATE creator_clicks_media_cleanup SET status="failed",attempts=attempts+1,last_error="Unable to remove media file" WHERE brand_id=? AND id=?')->execute([$brandId,$id]);
    }
    $storageRoot=realpath(__DIR__.'/../uploads/creator-clicks/brand-'.$brandId);
    if($storageRoot!==false){
        foreach(glob($storageRoot.DIRECTORY_SEPARATOR.'[0-9]*',GLOB_ONLYDIR)?:[] as $creatorDirPath){
            $creatorId=(int)basename($creatorDirPath);if($creatorId<=0)continue;
            foreach(glob($creatorDirPath.DIRECTORY_SEPARATOR.'*')?:[] as $filePath){
                $filename=basename($filePath);if(!is_file($filePath)||!preg_match('/^[a-f0-9]{32}\\.(jpg|png|webp|mp4|mov|webm)$/i',$filename)||(int)filemtime($filePath)>time()-86400)continue;
                $postRef=$pdo->prepare('SELECT 1 FROM creator_clicks_posts WHERE brand_id=? AND creator_id=? AND deleted_at IS NULL AND JSON_SEARCH(media_manifest,"one",?) IS NOT NULL LIMIT 1');$postRef->execute([$brandId,$creatorId,$filename]);
                $profileRef=$pdo->prepare('SELECT 1 FROM creator_clicks_profiles WHERE brand_id=? AND user_id=? AND (avatar_path=? OR channel_avatar_path=? OR background_path=?) LIMIT 1');$profileRef->execute([$brandId,$creatorId,$filename,$filename,$filename]);
                if(!$postRef->fetchColumn()&&!$profileRef->fetchColumn()&&@unlink($filePath))$orphaned++;
            }
        }
    }
    $summary[$brandKey]=['expired_channels_purged'=>$channelsPurged,'expired_posts_checked'=>count($expiredRows),'media_files_deleted'=>$deleted,'abandoned_uploads_deleted'=>$orphaned];
}
echo json_encode(['brands'=>$summary],JSON_UNESCAPED_SLASHES).PHP_EOL;
