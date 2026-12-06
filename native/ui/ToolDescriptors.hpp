#pragma once

#include <string>
#include <vector>

namespace landscaper::ui {

struct ToolDescriptor {
  std::string id;
  std::string name;
  std::string workspace;
  std::string purpose;
  std::string whenToUse;
  std::string example;
  std::string controls;
  std::string modifiers;
  std::string brushTip;
  std::string undoBehavior;
  std::string shortcut;
};

const std::vector<ToolDescriptor>& getToolDescriptors();
const ToolDescriptor* findToolDescriptor(const std::string& id);

}  // namespace landscaper::ui
