cbuffer WaterConstants : register(b0) {
  float4x4 uViewProj;
  float4 uWaterTimeParams;   // x: waveTime, y: texTime, z: waterLevel, w: waterRadius
  float4 uWaterModeParams;   // x: surfaceMode (0=Plane, 1=Ocean), y: waveScale, z: waveAmp, w: waveDirRad
  float4 uWaterDetailParams; // x: waveSpeed, y: waveDetail (1..4), z: oceanSeed, w: worldSize
  float4 uWaterColorTint;    // rgb: shallow tint, a: opacity
  float4 uWaterDeepColor;    // rgb: deep tint, a: shoreDepth
};

struct WaterVSInput {
  float3 position : POSITION;
  float3 normal   : NORMAL;
  float2 uv       : TEXCOORD0;
};

struct WaterVSOutput {
  float4 clipPos   : SV_POSITION;
  float3 worldPos  : TEXCOORD0;
  float3 worldNorm : TEXCOORD1;
  float2 uv        : TEXCOORD2;
};

float evalOceanWave(float wx, float wz, float tSec) {
  float waveAmp = uWaterModeParams.z;
  if (waveAmp <= 1e-5) return 0.0;

  float dirRad = uWaterModeParams.w;
  float waveScale = uWaterModeParams.y;
  float waveSpeed = uWaterDetailParams.x;
  int detail = clamp((int)round(uWaterDetailParams.y), 1, 4);
  float seed = uWaterDetailParams.z;

  float sum = 0.0;
  float normWeight = 0.0;

  [unroll]
  for (int oct = 0; oct < 4; ++oct) {
    if (oct >= detail) break;
    float fOct = (float)oct;
    float signVal = (fmod(fOct, 2.0) < 0.5) ? 1.0 : -1.0;
    float seedJitter = (fmod(seed, 97.0) / 97.0 - 0.5) * 0.18 * fOct;
    float ang = dirRad + signVal * 0.24 * fOct + seedJitter;
    float2 dir = float2(cos(ang), sin(ang));
    float freq = (0.14 + fOct * 0.11) * waveScale;
    float spd = (0.9 + fOct * 0.35) * waveSpeed;
    float phase = seed * 0.037 + fOct * 1.91;
    float w = 1.0 / pow(1.85, fOct);
    sum += sin(dot(float2(wx, wz), dir) * freq + tSec * spd + phase) * w;
    normWeight += w;
  }

  return (sum / max(1e-5, normWeight)) * waveAmp;
}

WaterVSOutput main(WaterVSInput input) {
  WaterVSOutput output;
  float3 pos = input.position;
  float3 norm = normalize(input.normal);

  if (uWaterModeParams.x > 0.5) {
    float waveTime = uWaterTimeParams.x;
    float disp = evalOceanWave(pos.x, pos.z, waveTime);
    pos.y = uWaterTimeParams.z + disp;

    float eps = 0.35;
    float hL = evalOceanWave(pos.x - eps, pos.z, waveTime);
    float hR = evalOceanWave(pos.x + eps, pos.z, waveTime);
    float hD = evalOceanWave(pos.x, pos.z - eps, waveTime);
    float hU = evalOceanWave(pos.x, pos.z + eps, waveTime);
    norm = normalize(float3(hL - hR, 2.0 * eps, hD - hU));
  } else {
    pos.y = uWaterTimeParams.z;
    norm = float3(0.0, 1.0, 0.0);
  }

  output.clipPos = mul(uViewProj, float4(pos, 1.0));
  output.worldPos = pos;
  output.worldNorm = norm;
  output.uv = input.uv;
  return output;
}
