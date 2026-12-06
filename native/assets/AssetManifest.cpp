#include "AssetManifest.hpp"

#include <cctype>
#include <fstream>
#include <sstream>

namespace landscaper::assets {
namespace {

bool extractStringField(const std::string& obj, const std::string& key, std::string& outVal) {
  const std::string pattern = "\"" + key + "\"";
  size_t pos = obj.find(pattern);
  if (pos == std::string::npos) return false;
  pos = obj.find(':', pos + pattern.size());
  if (pos == std::string::npos) return false;
  ++pos;
  while (pos < obj.size() && std::isspace(static_cast<unsigned char>(obj[pos]))) ++pos;
  if (pos >= obj.size() || obj[pos] != '"') return false;
  ++pos;
  std::string val;
  while (pos < obj.size()) {
    const char ch = obj[pos++];
    if (ch == '\\' && pos < obj.size()) {
      val.push_back(obj[pos++]);
    } else if (ch == '"') {
      outVal = val;
      return true;
    } else {
      val.push_back(ch);
    }
  }
  return false;
}

bool extractIntField(const std::string& text, const std::string& key, int& outVal) {
  const std::string pattern = "\"" + key + "\"";
  size_t pos = text.find(pattern);
  if (pos == std::string::npos) return false;
  pos = text.find(':', pos + pattern.size());
  if (pos == std::string::npos) return false;
  ++pos;
  while (pos < text.size() && std::isspace(static_cast<unsigned char>(text[pos]))) ++pos;
  size_t end = pos;
  while (end < text.size() && (std::isdigit(static_cast<unsigned char>(text[end])) || text[end] == '-')) ++end;
  if (end == pos) return false;
  try {
    outVal = std::stoi(text.substr(pos, end - pos));
    return true;
  } catch (...) {
    return false;
  }
}

size_t findMatchingBracket(const std::string& text, size_t openPos, char openChar, char closeChar) {
  int depth = 0;
  bool inString = false;
  for (size_t i = openPos; i < text.size(); ++i) {
    const char ch = text[i];
    if (ch == '"' && (i == 0 || text[i - 1] != '\\')) {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch == openChar) ++depth;
    else if (ch == closeChar) {
      --depth;
      if (depth == 0) return i;
    }
  }
  return std::string::npos;
}

std::vector<AssetEntry> parseCategoryArray(const std::string& text, const std::string& categoryKey) {
  std::vector<AssetEntry> list;
  const std::string key = "\"" + categoryKey + "\"";
  size_t pos = text.find(key);
  if (pos == std::string::npos) return list;
  pos = text.find('[', pos);
  if (pos == std::string::npos) return list;
  const size_t closeArr = findMatchingBracket(text, pos, '[', ']');
  if (closeArr == std::string::npos) return list;

  size_t cursor = pos + 1;
  while (cursor < closeArr) {
    const size_t objStart = text.find('{', cursor);
    if (objStart == std::string::npos || objStart >= closeArr) break;
    const size_t objEnd = findMatchingBracket(text, objStart, '{', '}');
    if (objEnd == std::string::npos || objEnd > closeArr) break;

    const std::string obj = text.substr(objStart, objEnd - objStart + 1);
    AssetEntry entry;
    extractStringField(obj, "id", entry.id);
    extractStringField(obj, "name", entry.name);
    extractStringField(obj, "category", entry.category);
    extractStringField(obj, "relativePath", entry.relativePath);
    extractStringField(obj, "url", entry.url);
    extractStringField(obj, "origin", entry.origin);
    if (entry.category.empty()) entry.category = categoryKey;
    if (!entry.id.empty()) {
      list.push_back(std::move(entry));
    }
    cursor = objEnd + 1;
  }
  return list;
}

}  // namespace

bool AssetManifest::loadFromFile(const std::string& path, AssetManifest& outManifest) {
  std::ifstream ifs(path);
  if (!ifs.is_open()) return false;
  std::ostringstream ss;
  ss << ifs.rdbuf();
  const std::string json = ss.str();
  if (json.empty()) return false;

  outManifest = AssetManifest{};
  if (!extractIntField(json, "schemaVersion", outManifest.schemaVersion)) {
    extractIntField(json, "version", outManifest.schemaVersion);
  }
  if (!extractIntField(json, "totalAssets", outManifest.totalAssets)) {
    extractIntField(json, "totalCount", outManifest.totalAssets);
  }

  outManifest.brushMasks = parseCategoryArray(json, "brush-masks");
  outManifest.brushTiles = parseCategoryArray(json, "brush-tiles");
  outManifest.heightMaps = parseCategoryArray(json, "height-maps");
  outManifest.textures = parseCategoryArray(json, "textures");

  for (const auto& e : outManifest.brushMasks) outManifest.entries.push_back(e);
  for (const auto& e : outManifest.brushTiles) outManifest.entries.push_back(e);
  for (const auto& e : outManifest.heightMaps) outManifest.entries.push_back(e);
  for (const auto& e : outManifest.textures) outManifest.entries.push_back(e);

  return !outManifest.entries.empty();
}

}  // namespace landscaper::assets
