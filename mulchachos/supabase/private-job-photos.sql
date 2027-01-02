-- Applied to production Jan 2, 2027.
-- Customer job photos (their houses) were readable by anyone who had the address of the file, and
-- anyone could upload. Now only the owner's login and the crew app can reach them; the admin shows
-- them through links that expire after an hour. Photos for the public site live in material-photos.
drop policy if exists jobphotos_public_read on storage.objects;
drop policy if exists job_photos_bucket_read on storage.objects;
drop policy if exists jobphotos_public_insert on storage.objects;
update storage.buckets set public = false where id = 'job-photos';
