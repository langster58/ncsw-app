import React from "react";
import { Text, View, Pressable } from "react-native";
import { colors, fonts } from "@/ui";
import { controls } from "@/lib/builder";

export function InstallationFilters({
  filters,
  onChange,
}: {
  filters: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <View
      style={{
        padding: 20,
        gap: 16,
        borderRadius: 16,
        backgroundColor: "#f1f5f9",
      }}
    >
      <Text
        style={{ fontFamily: fonts.display, fontSize: 22, color: colors.ink }}
      >
        How should the installation fit your life?
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22 }}>
        Optional filters for this vehicle. Choose what matters and leave the
        rest open. We only show documented matches. Confirm the details with the
        shop before installation.
      </Text>
      {controls.map(([title, choices]) => (
        <View key={title} style={{ gap: 7 }}>
          <Text style={{ fontFamily: fonts.body, fontWeight: "600" }}>
            {title}
          </Text>
          <View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>
            {choices.map(([key, label]) => {
              const selected = filters.includes(key);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    const other = filters.filter(
                      (x) => !choices.some(([k]) => k === x),
                    );
                    onChange(selected ? other : [...other, key]);
                  }}
                  style={{
                    borderRadius: 20,
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    backgroundColor: selected ? "#114a78" : "white",
                    borderWidth: 1,
                    borderColor: selected ? "#114a78" : "#c7d2de",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: fonts.body,
                      fontSize: 14,
                      color: selected ? "white" : colors.ink,
                    }}
                  >
                    {selected ? "✓ " : ""}
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {filters.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => onChange([])}>
          <Text
            style={{
              fontFamily: fonts.body,
              color: "#075590",
              paddingVertical: 8,
            }}
          >
            Clear installation filters
          </Text>
        </Pressable>
      )}
    </View>
  );
}
