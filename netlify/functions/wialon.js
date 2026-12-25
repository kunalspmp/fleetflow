// Netlify Serverless Function proxy for Wialon (my.fms.uz) to bypass browser CORS

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json, text/plain, */*" } });
  const text = await res.text();
  try {
    return { httpStatus: res.status, data: JSON.parse(text), raw: text };
  } catch {
    return { httpStatus: res.status, data: null, raw: text.slice(0, 300) };
  }
}

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  const token =
    process.env.WIALON_TOKEN ||
    "78ccc1d37a06070c437e4e4ba36bdb6906AAB68EAE85CA38FAC30FBDDBE31FAE8A017141";
  const baseUrl = (process.env.WIALON_BASE_URL || "https://my.fms.uz").replace(/\/$/, "");

  let sid = null;

  try {
    const loginUrl = `${baseUrl}/wialon/ajax.html?svc=token/login&params=${encodeURIComponent(
      JSON.stringify({ token })
    )}`;
    const login = await fetchJson(loginUrl);

    if (!login.data || !login.data.eid) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({
          ok: false,
          error: "Wialon login failed",
          httpStatus: login.httpStatus,
          details: login.data || login.raw
        })
      };
    }

    sid = login.data.eid;

    const searchParams = {
      spec: {
        itemsType: "avl_unit",
        propName: "sys_name",
        propValueMask: "*",
        sortType: "sys_name"
      },
      force: 1,
      flags: 1025,
      from: 0,
      to: 0
    };

    const searchUrl = `${baseUrl}/wialon/ajax.html?svc=core/search_items&sid=${encodeURIComponent(
      sid
    )}&params=${encodeURIComponent(JSON.stringify(searchParams))}`;
    const search = await fetchJson(searchUrl);

    if (!search.data || search.data.error) {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          ok: false,
          error: "Wialon search_items failed",
          details: search.data || search.raw
        })
      };
    }

    const units = (Array.isArray(search.data.items) ? search.data.items : []).map((u) => ({
      name: u.nm || "",
      lat: u.pos ? u.pos.y : null,
      lng: u.pos ? u.pos.x : null,
      speed: u.pos ? u.pos.s : 0,
      course: u.pos ? u.pos.c : 0,
      timestamp: u.pos ? u.pos.t : null
    }));

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, count: units.length, units })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: err.message || String(err) })
    };
  } finally {
    if (sid) {
      try {
        await fetch(`${baseUrl}/wialon/ajax.html?svc=core/logout&sid=${encodeURIComponent(sid)}`);
      } catch {}
    }
  }
};
