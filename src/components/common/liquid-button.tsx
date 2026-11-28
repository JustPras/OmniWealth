import React, { useRef, useCallback } from 'react';
import {
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  Animated,
  Pressable,
  View,
} from 'react-native';
import { useTheme, isDarkTheme, radius } from '../../theme/tokens';
import { Icon, IconName } from './icon';
import { LogoSpinner } from './logo-loader';
import { triggerHaptic } from '../../utils/haptics';

export type LiquidButtonVariant = 'clear' | 'azure' | 'obsidian';
export type LiquidButtonSize = 'sm' | 'md' | 'lg';

export interface LiquidButtonProps {
  title?: string;
  icon?: IconName;
  iconPosition?: 'left' | 'right';
  iconSize?: number;
  variant?: LiquidButtonVariant;
  size?: LiquidButtonSize;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  hitSlop?: number;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  children?: React.ReactNode;
}

/**
 * Apple HIG Pill / Prominent Action Button
 * Follows buttons.md: prominent system tint fill for primary actions, subtle system fill for secondary.
 * Zero decorative gradients or ripple splash overlays.
 */
export const LiquidButton: React.FC<LiquidButtonProps> = ({
  title,
  icon,
  iconPosition = 'left',
  iconSize,
  variant = 'clear',
  size = 'md',
  onPress,
  disabled = false,
  loading = false,
  style,
  textStyle,
  hitSlop = 6,
  accessibilityLabel,
  accessibilityRole = 'button',
  children,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    if (disabled || loading) return;
    triggerHaptic('light');
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 0.97,
        tension: 240,
        friction: 18,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.78,
        duration: 80,
        useNativeDriver: true,
      }),
    ]).start();
  }, [disabled, loading, scaleAnim, opacityAnim]);

  const handlePressOut = useCallback(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 200,
        friction: 16,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [scaleAnim, opacityAnim]);

  const backgroundColor =
    variant === 'azure'
      ? theme.tint
      : variant === 'obsidian'
      ? isDark
        ? '#FFFFFF'
        : '#1C1C1E'
      : theme.segBg;

  const labelColor =
    variant === 'azure'
      ? '#FFFFFF'
      : variant === 'obsidian'
      ? isDark
        ? '#000000'
        : '#FFFFFF'
      : theme.tint;

  const resolvedHeight = size === 'sm' ? 36 : size === 'lg' ? 50 : 44;
  const resolvedFontSize = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;
  const resolvedIconSize = iconSize || (size === 'sm' ? 14 : size === 'lg' ? 18 : 16);
  const resolvedPaddingH = size === 'sm' ? 14 : size === 'lg' ? 22 : 16;

  return (
    <Pressable
      onPress={() => {
        if (!disabled && !loading && onPress) {
          onPress();
        }
      }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel || title}
      accessibilityRole={accessibilityRole}
      style={style}
    >
      <Animated.View
        style={[
          styles.buttonContainer,
          {
            minHeight: resolvedHeight,
            paddingHorizontal: resolvedPaddingH,
            borderRadius: radius.pill,
            backgroundColor,
            opacity: disabled ? 0.45 : opacityAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        {loading ? (
          <LogoSpinner size={resolvedIconSize + 4} color={labelColor} />
        ) : children ? (
          children
        ) : (
          <View style={styles.contentRow}>
            {icon && iconPosition === 'left' && (
              <Icon name={icon} size={resolvedIconSize} color={labelColor} />
            )}
            {title && (
              <Text
                style={[
                  styles.labelText,
                  {
                    color: labelColor,
                    fontSize: resolvedFontSize,
                    fontWeight: variant === 'azure' || variant === 'obsidian' ? '600' : '500',
                  },
                  textStyle,
                ]}
              >
                {title}
              </Text>
            )}
            {icon && iconPosition === 'right' && (
              <Icon name={icon} size={resolvedIconSize} color={labelColor} />
            )}
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  buttonContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  labelText: {
    letterSpacing: -0.2,
  },
});
