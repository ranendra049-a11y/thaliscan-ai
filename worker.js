export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    if (url.pathname === "/api/scan" && request.method === "POST") {
      try {
        if (!env.GEMINI_API_KEY) {
          return Response.json(
            { error: "GEMINI_API_KEY is missing in Cloudflare Secrets" },
            { status: 500 }
          );
        }

        const body = await request.json();
        const rawImage = body.image || body.imageBase64 || body.dataUrl || "";
        const base64Data = rawImage.includes(",")
          ? rawImage.split(",")[1]
          : rawImage;
        const mimeType =
          body.mimeType ||
          rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/)?.[1] ||
          "image/jpeg";
        const style = body.cookingStyle || body.style || "Standard home-cooked";

        if (!base64Data) {
          return Response.json(
            { error: "No image data received" },
            { status: 400 }
          );
        }

        const promptText =
          body.prompt ||
          `Analyze this food image (cooking style: ${style}). Return ONLY valid JSON with keys: dishName (string), servingSize (string), calories (number), protein (number), carbs (number), fat (number), fiber (number), items (array of objects with name, portion, calories, protein, carbs, fat), and notes (string).`;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: promptText },
                    { inline_data: { mime_type: mimeType, data: base64Data } },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
              },
            }),
          }
        );

        const geminiData = await geminiRes.json();
        if (!geminiRes.ok) {
          return Response.json(
            { error: geminiData.error?.message || "Gemini API error" },
            { status: geminiRes.status }
          );
        }

        const rawText =
          geminiData.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const cleanJson = rawText.replace(/```json|```/g, "").trim();

        return new Response(cleanJson, {
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        });
      } catch (err) {
        return Response.json(
          { error: err.message || "Scan failed" },
          { status: 500 }
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
