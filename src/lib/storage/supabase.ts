function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET;
  if (!url || !key || !bucket) throw new Error('Supabase Storage environment variables are missing.');
  return { url: url.replace(/\/$/, ''), key, bucket };
}

export async function uploadPhoto(path: string, file: File) {
  const { url, key, bucket } = cfg();
  const response = await fetch(url + '/storage/v1/object/' + bucket + '/' + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      apikey: key,
      'Content-Type': file.type,
      'x-upsert': 'true',
    },
    body: await file.arrayBuffer(),
    cache: 'no-store',
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error('Supabase upload failed (' + response.status + '): ' + (detail || response.statusText).slice(0, 500));
  }
}

export async function getPhoto(path: string) {
  const { url, key, bucket } = cfg();
  const response = await fetch(url + '/storage/v1/object/' + bucket + '/' + path, {
    headers: { Authorization: 'Bearer ' + key, apikey: key },
    cache: 'no-store',
  });
  if (!response.ok) return null;
  return {
    body: await response.arrayBuffer(),
    type: response.headers.get('content-type') || 'application/octet-stream',
  };
}
