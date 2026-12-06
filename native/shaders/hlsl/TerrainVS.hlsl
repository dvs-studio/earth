cbuffer FrameConstants : register(b0) {
  float4x4 uViewProj;
  float4 uSunDirAndExposure;
  float4 uLayerScales;
  float4 uOverlayParams;  // x: overlayMode, y: waterLevel
};

struct VSInput {
  float3 position : POSITION;
  float3 normal   : NORMAL;
  float4 weights  : COLOR0;
};

struct VSOutput {
  float4 clipPos   : SV_POSITION;
  float3 worldPos  : TEXCOORD0;
  float3 worldNorm : TEXCOORD1;
  float4 weights   : COLOR0;
};

VSOutput main(VSInput input) {
  VSOutput output;
  output.clipPos = mul(uViewProj, float4(input.position, 1.0));
  output.worldPos = input.position;
  output.worldNorm = normalize(input.normal);
  output.weights = input.weights;
  return output;
}
