#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace landscaper::assets {

struct AssetEntry {
  std::string id;
  std::string name;
  std::string category;
  std::string relativePath;
  std::string url;
  std::string origin;
};

struct AssetManifest {
  int schemaVersion = 0;
  int totalAssets = 0;
  std::vector<AssetEntry> textures;
  std::vector<AssetEntry> brushMasks;
  std::vector<AssetEntry> brushTiles;
  std::vector<AssetEntry> heightMaps;
  std::vector<AssetEntry> entries;

  static bool loadFromFile(const std::string& path, AssetManifest& outManifest);
};

}  // namespace landscaper::assets
