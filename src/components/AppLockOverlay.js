import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Lock, Fingerprint } from 'lucide-react-native';
import { authenticateWithBiometrics } from '../services/appLock';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function AppLockOverlay({ onUnlock }) {
  const { colors, isTerminal, monoFont } = useTheme();
  const { t } = useI18n();
  const [isChecking, setIsChecking] = useState(false);
  const [failedMsg, setFailedMsg] = useState('');
  const autoPromptedRef = useRef(false);

  const handleAuthenticate = useCallback(async () => {
    if (isChecking) return;
    setIsChecking(true);
    setFailedMsg('');
    try {
      const res = await authenticateWithBiometrics({
        promptMessage: t('appLock.promptMessage'),
        cancelLabel: t('common.cancel'),
        fallbackLabel: t('appLock.fallbackLabel'),
      });
      if (res.success) {
        if (typeof onUnlock === 'function') onUnlock();
      } else if (res.error === 'UNAVAILABLE') {
        setFailedMsg(t('appLock.unavailable'));
      } else {
        setFailedMsg(t('appLock.failed'));
      }
    } finally {
      setIsChecking(false);
    }
  }, [isChecking, onUnlock, t]);

  useEffect(() => {
    if (autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    handleAuthenticate();
  }, [handleAuthenticate]);

  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
      }}
    >
      <View
        style={{
          width: 76,
          height: 76,
          borderRadius: isTerminal ? 14 : 24,
          backgroundColor: colors.card,
          borderColor: colors.primaryBorder,
          borderWidth: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 20,
        }}
      >
        <Lock size={34} color={colors.primary} />
      </View>

      <Text
        style={{
          color: colors.foreground,
          fontFamily: monoFont,
          fontSize: 22,
          fontWeight: '800',
          marginBottom: 6,
          textAlign: 'center',
        }}
      >
        {t('appLock.lockedTitle')}
      </Text>
      <Text
        style={{
          color: colors.mutedForeground,
          fontSize: 13,
          lineHeight: 20,
          textAlign: 'center',
          marginBottom: 28,
          maxWidth: 280,
        }}
      >
        {t('appLock.lockedBody')}
      </Text>

      {failedMsg ? (
        <Text
          style={{
            color: colors.warning,
            fontSize: 12,
            marginBottom: 16,
            textAlign: 'center',
          }}
        >
          {failedMsg}
        </Text>
      ) : null}

      <TouchableOpacity
        onPress={handleAuthenticate}
        disabled={isChecking}
        activeOpacity={0.8}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          backgroundColor: colors.primary,
          borderRadius: 999,
          paddingHorizontal: 26,
          paddingVertical: 13,
          minWidth: 190,
        }}
      >
        {isChecking ? (
          <ActivityIndicator size="small" color={colors.primaryForeground} />
        ) : (
          <>
            <Fingerprint size={19} color={colors.primaryForeground} />
            <Text
              style={{
                color: colors.primaryForeground,
                fontSize: 14,
                fontWeight: '700',
              }}
            >
              {t('appLock.unlockBtn')}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}
