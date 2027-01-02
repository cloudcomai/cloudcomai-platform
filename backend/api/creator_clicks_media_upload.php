; CloudComAI chat attachment requirements.
; Supports up to 10 attachments, with a 60 MiB combined limit and no lower per-file cap.
; Allow multipart overhead above the 60 MiB application batch cap.
; Hosts that support per-directory PHP configuration (including PHP-FPM) apply these values.
; If production disables .user.ini, apply the same settings in PHP/FPM configuration.
; Creator Clicks accepts a 250 MB combined media batch uploaded in individual requests; images are limited to 10 MB and videos to 60 MB.
; Chat and other endpoints retain their own application-level validation policies.
upload_max_filesize = 250M
post_max_size = 70M
max_file_uploads = 10
max_execution_time = 300
max_input_time = 300
