exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const { imageBase64, mods, color, customPrompt } = JSON.parse(event.body);
    const apiKey = process.env.GEMINI_API_KEY;

    // Separa el tipo de imagen y el base64 puro
    const match = imageBase64.match(/^data:(image\/\w+);base64,(.+)$/);
    const mimeType = match ? match[1] : "image/jpeg";
    const base64Data = match ? match[2] : imageBase64;

    const prompt = `Edit this exact car photo realistically as a professional automotive custom shop preview.
Keep the exact same car model, angle, background, and lighting.
Apply these modifications: ${mods && mods.length ? mods.join(", ") : "subtle clean upgrade"}.
${color && color !== "Original" ? `Change the car body paint color to ${color} with realistic glossy/satin reflections.` : ""}
${customPrompt ? `Extra client requests: ${customPrompt}.` : ""}
Make it photorealistic, no text, no watermarks.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64Data } }
            ]
          }],
          generationConfig: { responseModalities: ["IMAGE"] }
        })
      }
    );

    const data = await response.json();
    const imgPart = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData || p.inline_data);
    const outBase64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
    const outMime = imgPart?.inlineData?.mimeType || imgPart?.inline_data?.mime_type || "image/png";

    if (!outBase64) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: "No image returned", details: data }) };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ generatedImageUrl: `data:${outMime};base64,${outBase64}` })
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
};
