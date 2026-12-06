cbuffer FrameConstants : register(b0) {
  float4x4 uViewProj;
  float4 uSunDirAndExposure;
  float4 uLayerScales;
  float4 uOverlayParams;  // x: overlayMode, y: waterLevel
};

Texture2D uLayer0Albedo : register(t0);
Texture2D uLayer1Albedo : register(t1);
Texture2D uLayer2Albedo : register(t2);
Texture2D uLayer3Albedo : register(t3);
SamplerState uLinearWrap : register(s0);

struct PSInput {
  float4 clipPos   : SV_POSITION;
  float3 worldPos  : TEXCOORD0;
  float3 worldNorm : TEXCOORD1;
  float4 weights   : COLOR0;
};

float3 sampleTriplanar(Texture2D tex, float3 wp, float3 n, float scale, float sharpness) {
  float3 an = pow(abs(n) + 1e-4, sharpness);
  float3 blend = an / max(1e-4, an.x + an.y + an.z);
  float3 cx = tex.Sample(uLinearWrap, wp.zy * scale).rgb;
  float3 cy = tex.Sample(uLinearWrap, wp.xz * scale).rgb;
  float3 cz = tex.Sample(uLinearWrap, wp.xy * scale).rgb;
  return cx * blend.x + cy * blend.y + cz * blend.z;
}

float4 main(PSInput input) : SV_TARGET {
  float3 n = normalize(input.worldNorm);
  float4 w = max(input.weights, 0.0);
  float sumW = max(1e-4, w.x + w.y + w.z + w.w);
  w /= sumW;

  float3 c0 = sampleTriplanar(uLayer0Albedo, input.worldPos, n, uLayerScales.x, 4.0);
  float3 c1 = sampleTriplanar(uLayer1Albedo, input.worldPos, n, uLayerScales.y, 5.0);
  float3 c2 = sampleTriplanar(uLayer2Albedo, input.worldPos, n, uLayerScales.z, 3.5);
  float3 c3 = sampleTriplanar(uLayer3Albedo, input.worldPos, n, uLayerScales.w, 4.5);

  float3 albedo = c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w;
  float3 sunDir = normalize(uSunDirAndExposure.xyz);
  float ndotl = saturate(dot(n, sunDir));
  float3 lit = albedo * (0.28 + 0.85 * ndotl) * uSunDirAndExposure.w;
  return float4(saturate(lit), 1.0);
}
