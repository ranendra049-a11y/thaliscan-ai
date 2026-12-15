export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "GEMINI_API_KEY is missing in Cloudflare settings." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const { imageBase64, mimeType } = await context.request.json();
    if (!imageBase64) {
      return new Response(
        JSON.stringify({ error: "No meal image received." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const prompt = `You are an expert Indian clinical nutritionist and food recognition AI for ThaliScan (thaliscan.in).
Analyze the uploaded food image carefully. Identify every distinct dish, bread (roti/naan/paratha/dosa/idli), curry, dal, rice, chutney, salad, sweet, or beverage visible on the plate/thali.
Estimate realistic Indian serving portion descriptions, approximate weight in grams, calories (kcal), protein (g), carbs (g), fat (g), and dietary fiber (g) for each dish.
Also provide:
- A descriptive mealName (e.g., "Punjabi Paneer Thali" or "Masala Dosa Breakfast")
- An overall healthScore from 1 to 10 (10 being exceptionally balanced, nutrient-dense, and moderate in oil/sugar)
- 2 to 4 concise dietaryTags (e.g., "Vegetarian", "High Protein", "High Carb", "Gluten-Free", "Rich in Fiber")
- 2 to 3 actionable, practical Indian nutrition tips tailored to this exact meal (e.g., pairing with curd/salad, portion balance, glycemic control).
If the image does not appear to contain food, return an empty items array and explain in mealName.`;

    const payload = {
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            mealName: { type: "STRING" },
            healthScore: { type: "INTEGER" },
            dietaryTags: { type: "ARRAY", items: { type: "STRING" } },
            nutritionTips: { type: "ARRAY", items: { type: "STRING" } },
            items: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  name: { type: "STRING" },
                  portion: { type: "STRING" },
                  weightGrams: { type: "NUMBER" },
                  calories: { type: "NUMBER" },
                  protein: { type: "NUMBER" },
                  carbs: { type: "NUMBER" },
                  fat: { type: "NUMBER" },
                  fiber: { type: "NUMBER" }
                },
                required: ["name", "portion", "weightGrams", "calories", "protein", "carbs", "fat", "fiber"]
              }
            }
          },
          required: ["mealName", "healthScore", "dietaryTags", "nutritionTips", "items"]
        }
      }
    };

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    );

    const data = await geminiRes.json();
    const rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawJsonText) {
      return new Response(
        JSON.stringify({ error: "Gemini returned an empty response.", details: data }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(rawJsonText, {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message || "Server scan error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
