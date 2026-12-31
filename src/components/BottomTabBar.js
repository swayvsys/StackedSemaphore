import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, PlaySquare, CalendarClock, Settings } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

const TABS = [
  { id: 'tasks', labelKey: 'tab.tasks', Icon: Activity },
  { id: 'templates', labelKey: 'tab.templates', Icon: PlaySquare },
  { id: 'ops', labelKey: 'tab.ops', Icon: CalendarClock },
  { id: 'settings', labelKey: 'tab.settings', Icon: Settings },
];

export default function BottomTabBar({ activeTab, onSelectTab, runningCount = 0 }) {
  const insets = useSafeAreaInsets();
  const { colors, isTerminal, monoFont } = useTheme();
  const { t } = useI18n();

  return (
    <View
      style={{
        backgroundColor: colors.sidebar,
        borderTopWidth: 1,
        borderTopColor: colors.borderSubtle,
        paddingBottom:
          insets.bottom > 0 ? insets.bottom + 8 : Platform.OS === 'ios' ? 24 : 12,
        paddingTop: 10,
        paddingHorizontal: 10,
      }}
      className="flex-row items-center justify-around"
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const IconComponent = tab.Icon;

        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => onSelectTab(tab.id)}
            activeOpacity={0.75}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 8,
              paddingHorizontal: 4,
              marginHorizontal: 2,
              borderRadius: isTerminal ? 8 : 16,
              backgroundColor: isActive ? colors.activeTabBg : 'transparent',
              borderWidth: isTerminal && isActive ? 1 : 0,
              borderColor: isTerminal && isActive ? colors.primaryBorder : 'transparent',
            }}
          >
            <View style={{ position: 'relative' }}>
              <IconComponent
                size={20}
                color={isActive ? colors.activeTabIcon : colors.subtleForeground}
                strokeWidth={isActive ? 2.2 : 1.75}
              />
              {tab.id === 'tasks' && runningCount > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -3,
                    right: -5,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors.warning,
                    borderWidth: 1,
                    borderColor: colors.sidebar,
                  }}
                />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={{
                color: isActive ? colors.activeTabText : colors.subtleForeground,
                fontFamily: monoFont,
                fontSize: isTerminal ? 10 : 11,
                fontWeight: isActive ? '600' : '400',
                marginTop: 3,
              }}
            >
              {t(tab.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
