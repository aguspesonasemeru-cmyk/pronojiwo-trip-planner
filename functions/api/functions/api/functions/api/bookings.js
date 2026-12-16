
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return json({ error: "Database belum terhubung" }, 503);
  }

  try {
    const body = await request.json();

    const name = String(body.name || "").trim();
    const date = String(body.date || "");
    const pax = Number(body.pax);
    const notes = String(body.notes || "").trim();
    const ids = body.destination_ids;

    if (body.website) {
      return json({ error: "Permintaan ditolak" }, 400);
    }

    if (
      name.length < 2 ||
      name.length > 100 ||
      notes.length > 1000 ||
      !Number.isInteger(pax) ||
      pax < 1 ||
      pax > 5 ||
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > 30 ||
      !ids.every(id => Number.isSafeInteger(id) && id > 0) ||
      new Set(ids).size !== ids.length
    ) {
      return json({ error: "Data booking tidak valid" }, 400);
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return json({ error: "Format tanggal tidak valid" }, 400);
    }

    const visitDate = new Date(date + "T00:00:00Z");

    if (
      Number.isNaN(visitDate.getTime()) ||
      visitDate.toISOString().slice(0, 10) !== date
    ) {
      return json({ error: "Tanggal tidak valid" }, 400);
    }

    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Jakarta"
    });

    if (date < today) {
      return json({ error: "Tanggal sudah berlalu" }, 400);
    }

    const placeholders = ids.map(() => "?").join(",");

    const result = await env.DB.prepare(
      `SELECT id, name, price FROM destinations
       WHERE is_active = 1 AND id IN (${placeholders})`
    ).bind(...ids).all();

    const destinations = result.results || [];

    if (destinations.length !== ids.length) {
      return json({ error: "Destinasi tidak tersedia" }, 400);
    }

    const total = destinations.reduce(
      (sum, d) => sum + Number(d.price), 0
    );

    if (!Number.isSafeInteger(total) || total < 0) {
      return json({ error: "Harga tidak valid" }, 500);
    }

    const saved = await env.DB.prepare(
      `INSERT INTO bookings
       (customer_name, visit_date, pax, destination_ids,
        total_price, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      name, date, pax, JSON.stringify(ids),
      total, notes, "pending"
    ).run();

    return json({
      success: true,
      booking_id: saved.meta.last_row_id,
      total,
      status: "pending"
    }, 201);

  } catch (error) {
    console.error("Booking error", error);
    return json({ error: "Gagal menyimpan booking" }, 500);
  }
}
