```javascript
// Netlify Serverless Function proxy for Wialon (my.fms.uz) to bypass browser CORS
// Returns live GPS coordinates (lat, lng, speed, timestamp) for all avl_unit vehicles.
// MiCODUS vehicles are intentionally left untouched.

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  // Prefer Netlify environment variable WIALON_TOKEN; fall back to the shared token
  const token =
    process.env.WIALON_TOKEN ||
    "78ccc1d37a06070c437e4e4ba36bdb6906AAB68EAE85CA38FAC30FBDDBE31FAE8A017141";
  const baseUrl = (process.env.WIALON_BASE_URL || "https://my.fms.uz").replace(/\/$/, "");

  try {
    // 1. Login to Wialon using token
    const loginUrl = `${baseUrl}/wialon/ajax.html?svc=token/login&params=${encodeURIComponent(
      JSON.stringify({ token })
    )}`;
    const loginRes = await fetch(loginUrl);
    const loginData = await loginRes.json();

    if (!loginData || !loginData.eid) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({ ok: false, error: "Wialon login failed", details: loginData })
      };
    }

    const sid = loginData.eid;

    // 2. Fetch all avl_unit vehicles with last known GPS position (flag 1025 = base + pos)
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
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();

    const units = (searchData && Array.isArray(searchData.items) ? searchData.items : []).map(
      (u) => ({
        name: u.nm || "",
        lat: u.pos ? u.pos.y : null,
        lng: u.pos ? u.pos.x : null,
        speed: u.pos ? u.pos.s : 0,
        course: u.pos ? u.pos.c : 0,
        timestamp: u.pos ? u.pos.t : null
      })
    );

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
  }
};
```
