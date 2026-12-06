#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <limits>
#include <string>
#include <vector>

namespace landscaper::io {

struct Png16Result {
  std::vector<uint8_t> bytes;
  float minY = 0.0f;
  float maxY = 1.0f;
};

inline uint32_t crc32(const uint8_t* data, size_t len) {
  uint32_t c = 0xffffffffu;
  for (size_t i = 0; i < len; ++i) {
    c ^= data[i];
    for (int k = 0; k < 8; ++k) {
      c = (c & 1u) ? (0xedb88320u ^ (c >> 1)) : (c >> 1);
    }
  }
  return c ^ 0xffffffffu;
}

inline uint32_t adler32(const uint8_t* data, size_t len) {
  uint32_t a = 1;
  uint32_t b = 0;
  for (size_t i = 0; i < len; ++i) {
    a = (a + data[i]) % 65521u;
    b = (b + a) % 65521u;
  }
  return (b << 16) | a;
}

inline void writeBe32(std::vector<uint8_t>& out, uint32_t v) {
  out.push_back(static_cast<uint8_t>((v >> 24) & 0xffu));
  out.push_back(static_cast<uint8_t>((v >> 16) & 0xffu));
  out.push_back(static_cast<uint8_t>((v >> 8) & 0xffu));
  out.push_back(static_cast<uint8_t>(v & 0xffu));
}

inline void appendChunk(std::vector<uint8_t>& out, const char type[4], const std::vector<uint8_t>& payload) {
  writeBe32(out, static_cast<uint32_t>(payload.size()));
  const size_t typeStart = out.size();
  out.insert(out.end(), type, type + 4);
  out.insert(out.end(), payload.begin(), payload.end());
  const uint32_t crc = crc32(out.data() + typeStart, 4 + payload.size());
  writeBe32(out, crc);
}

inline Png16Result encodeHeightmap16BitPng(const float* heights, int width, int height) {
  Png16Result res;
  float minY = std::numeric_limits<float>::infinity();
  float maxY = -std::numeric_limits<float>::infinity();
  const size_t total = static_cast<size_t>(width) * static_cast<size_t>(height);
  for (size_t i = 0; i < total; ++i) {
    minY = std::min(minY, heights[i]);
    maxY = std::max(maxY, heights[i]);
  }
  if (!std::isfinite(minY)) minY = 0.0f;
  if (!std::isfinite(maxY)) maxY = 1.0f;
  res.minY = minY;
  res.maxY = maxY;

  const float range = std::max(1e-4f, maxY - minY);
  const size_t rowStride = 1 + static_cast<size_t>(width) * 2;
  std::vector<uint8_t> raw(rowStride * static_cast<size_t>(height), 0);

  for (int y = 0; y < height; ++y) {
    const size_t rowOff = static_cast<size_t>(y) * rowStride;
    raw[rowOff] = 0;
    for (int x = 0; x < width; ++x) {
      const float norm = std::clamp((heights[static_cast<size_t>(y) * width + x] - minY) / range, 0.0f, 1.0f);
      const uint16_t u16 = static_cast<uint16_t>(std::llround(norm * 65535.0f));
      const size_t p = rowOff + 1 + static_cast<size_t>(x) * 2;
      raw[p] = static_cast<uint8_t>((u16 >> 8) & 0xffu);
      raw[p + 1] = static_cast<uint8_t>(u16 & 0xffu);
    }
  }

  std::vector<uint8_t> zlib;
  zlib.push_back(0x78);
  zlib.push_back(0x01);
  constexpr size_t kMaxBlock = 65535;
  for (size_t off = 0; off < raw.size(); off += kMaxBlock) {
    const size_t end = std::min(raw.size(), off + kMaxBlock);
    const uint16_t len = static_cast<uint16_t>(end - off);
    const uint16_t nlen = static_cast<uint16_t>(~len);
    zlib.push_back(end >= raw.size() ? 1 : 0);
    zlib.push_back(static_cast<uint8_t>(len & 0xffu));
    zlib.push_back(static_cast<uint8_t>((len >> 8) & 0xffu));
    zlib.push_back(static_cast<uint8_t>(nlen & 0xffu));
    zlib.push_back(static_cast<uint8_t>((nlen >> 8) & 0xffu));
    zlib.insert(zlib.end(), raw.begin() + static_cast<std::ptrdiff_t>(off), raw.begin() + static_cast<std::ptrdiff_t>(end));
  }
  writeBe32(zlib, adler32(raw.data(), raw.size()));

  const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  res.bytes.insert(res.bytes.end(), sig, sig + 8);

  std::vector<uint8_t> ihdr;
  writeBe32(ihdr, static_cast<uint32_t>(width));
  writeBe32(ihdr, static_cast<uint32_t>(height));
  ihdr.push_back(16);  // 16-bit depth
  ihdr.push_back(0);   // grayscale
  ihdr.push_back(0);
  ihdr.push_back(0);
  ihdr.push_back(0);

  appendChunk(res.bytes, "IHDR", ihdr);
  appendChunk(res.bytes, "IDAT", zlib);
  appendChunk(res.bytes, "IEND", {});
  return res;
}

inline bool writeHeightmap16BitPngFile(const std::string& path, const float* heights, int width, int height) {
  const auto encoded = encodeHeightmap16BitPng(heights, width, height);
  std::ofstream ofs(path, std::ios::binary);
  if (!ofs.is_open()) return false;
  ofs.write(reinterpret_cast<const char*>(encoded.bytes.data()), static_cast<std::streamsize>(encoded.bytes.size()));
  return ofs.good();
}

}  // namespace landscaper::io
