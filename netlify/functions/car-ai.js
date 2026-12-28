exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const { imageBase64, mods = [], color = "Original", customPrompt = "" } = JSON.parse(event.body || "{}");
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: "Falta GEMINI_API_KEY en Netlify" }) };
    }

    const match = imageBase64.match(/^data:(image\/\w+);base64,(.+)$/);
    const mimeType = match ? match[1] : "image/jpeg";
    const base64Data = match ? match[2] : imageBase64;

    const modsText = mods.length > 0 ? mods.join(", ") : "clean custom automotive styling";
    const colorText = color && color !== "Original" ? `Repaint the car body in ${color}.` : "Keep the original body paint color.";
    const extraText = customPrompt ? `Additional custom requests: ${customPrompt}.` : "";

    const prompt = `Edit this exact car photo realistically. Keep the same car angle, background, and lighting. Apply these modifications: ${modsText}. ${colorText} ${extraText} Return ONLY the edited photorealistic image of the car.`;

    const models = ["gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"];
    let lastError = "No image returned";

    for (const model of models) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: base64Data } }
              ]
            }],
            generationConfig: {
              responseModalities: ["IMAGE", "TEXT"]
            }
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        lastError = data?.error?.message || `HTTP ${response.status} en ${model}`;
        continue;
      }

      const parts = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find(p => p.inlineData && p.inlineData.data);

      if (imgPart) {
        const outMime = imgPart.inlineData.mimeType || "image/png";
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            generatedImageUrl: `data:${outMime};base64,${imgPart.inlineData.data}`
          })
        };
      }

      const textPart = parts.find(p => p.text);
      if (textPart) lastError = textPart.text.slice(0, 140);
    }

    return { statusCode: 500, headers, body: JSON.stringify({ error: lastError }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
};
