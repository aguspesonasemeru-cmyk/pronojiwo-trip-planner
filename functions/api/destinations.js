export async function onRequestGet(context) {
  try {
    if (!context.env.DB) return Response.json({error:'Database binding DB belum tersedia'}, {status:503});
    const result = await context.env.DB.prepare(
      'SELECT id, name, price, description FROM destinations WHERE is_active = 1 ORDER BY id ASC'
    ).all();
    return Response.json({destinations: result.results || []}, {
      headers: {'Cache-Control':'no-store'}
    });
  } catch (error) {
    console.error('Unable to read destinations', error);
    return Response.json({error:'Gagal membaca destinasi'}, {status:500});
  }
}
