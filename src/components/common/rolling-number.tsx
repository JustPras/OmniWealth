import React, { useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  Animated,
  StyleSheet,
  StyleProp,
  TextStyle,
  Platform,
} from 'react-native';

const REEL_GLYPHS = ['*', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

function getGlyphIndex(char: string): number {
  if (char === '*') return 0;
  const code = char.charCodeAt(0);
  if (code >= 48 && code <= 57) {
    return code - 48 + 1;
  }
  return -1;
}

interface RollingSlotProps {
  char: string;
  initialChar: string;
  cellHeight: number;
  textStyle: TextStyle;
  instant?: boolean;
  delayMs?: number;
}

const RollingSlot: React.FC<RollingSlotProps> = React.memo(
  ({ char, initialChar, cellHeight, textStyle, instant = false, delayMs = 0 }) => {
    const targetIdx = getGlyphIndex(char);
    const startIdx = getGlyphIndex(initialChar);
    const translateY = useRef(
      new Animated.Value(-(startIdx >= 0 ? startIdx : 1) * cellHeight)
    ).current;
    const lastIdxRef = useRef(startIdx >= 0 ? startIdx : 1);

    useEffect(() => {
      if (targetIdx < 0) return;
      const toVal = -targetIdx * cellHeight;

      if (instant) {
        translateY.stopAnimation();
        translateY.setValue(toVal);
        lastIdxRef.current = targetIdx;
        return;
      }

      if (lastIdxRef.current === targetIdx) {
        translateY.setValue(toVal);
        return;
      }

      lastIdxRef.current = targetIdx;

      const anim = Animated.spring(translateY, {
        toValue: toVal,
        damping: 22,
        stiffness: 230,
        mass: 0.82,
        delay: delayMs,
        useNativeDriver: true,
      });
      anim.start();

      return () => {
        anim.stop();
      };
    }, [targetIdx, cellHeight, instant, delayMs, translateY]);

    return (
      <View style={[styles.slotWindow, { height: cellHeight }]}>
        <Animated.View style={{ transform: [{ translateY }] }}>
          {REEL_GLYPHS.map((glyph) => (
            <Text
              key={glyph}
              selectable={false}
              allowFontScaling={false}
              style={[
                textStyle,
                styles.slotGlyph,
                {
                  height: cellHeight,
                  lineHeight: cellHeight,
                },
              ]}
            >
              {glyph}
            </Text>
          ))}
        </Animated.View>
      </View>
    );
  }
);

export interface RollingNumberProps {
  text: string;
  style?: StyleProp<TextStyle>;
  instant?: boolean;
  selectable?: boolean;
  accessibilityLabel?: string;
}

/**
 * NumberFlow-inspired vertical rolling digit reel for React Native.
 * Digits (`0`-`9`) and sensor mask (`*`) smoothly roll vertically via native-driver springs
 * whenever values rise, drop, switch currency, or toggle sensor mode.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  text,
  style,
  instant = false,
  selectable = false,
  accessibilityLabel,
}) => {
  const flatStyle = useMemo(() => StyleSheet.flatten(style) || {}, [style]);
  const fontSize = typeof flatStyle.fontSize === 'number' ? flatStyle.fontSize : 16;
  const cellHeight =
    typeof flatStyle.lineHeight === 'number'
      ? Math.max(flatStyle.lineHeight, Math.ceil(fontSize * 1.18))
      : Math.ceil(fontSize * 1.24);

  const containerLayoutStyle = useMemo(
    () => ({
      margin: flatStyle.margin,
      marginTop: flatStyle.marginTop,
      marginBottom: flatStyle.marginBottom,
      marginLeft: flatStyle.marginLeft,
      marginRight: flatStyle.marginRight,
      marginHorizontal: flatStyle.marginHorizontal,
      marginVertical: flatStyle.marginVertical,
      alignSelf: flatStyle.alignSelf,
    }),
    [flatStyle]
  );

  const prevTextRef = useRef(text);
  const prevChars = prevTextRef.current.split('');
  const chars = text.split('');

  useEffect(() => {
    prevTextRef.current = text;
  }, [text]);

  // Keep only typographic properties on inner glyphs so outer margins never shift reel slots
  const glyphTextStyle: TextStyle = useMemo(
    () => ({
      color: flatStyle.color,
      fontFamily: flatStyle.fontFamily,
      fontSize,
      fontWeight: flatStyle.fontWeight,
      fontStyle: flatStyle.fontStyle,
      letterSpacing: flatStyle.letterSpacing,
      textDecorationLine: flatStyle.textDecorationLine,
      fontVariant: ['tabular-nums'],
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    }),
    [flatStyle, fontSize]
  );

  // Align digit slots from the right so growing/shrinking numbers keep place-value continuity
  const lenDiff = chars.length - prevChars.length;

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? text}
      style={[containerLayoutStyle, styles.row]}
    >
      {chars.map((ch, idx) => {
        const glyphIdx = getGlyphIndex(ch);
        if (glyphIdx < 0) {
          return (
            <Text
              key={`sep-${idx}-${ch}`}
              selectable={selectable}
              allowFontScaling={false}
              style={[
                glyphTextStyle,
                styles.separatorChar,
                { height: cellHeight, lineHeight: cellHeight },
              ]}
            >
              {ch}
            </Text>
          );
        }

        const prevIdx = idx - lenDiff;
        const rawPrev = prevIdx >= 0 && prevIdx < prevChars.length ? prevChars[prevIdx] : ch;
        const initialChar = getGlyphIndex(rawPrev) >= 0 ? rawPrev : ch;
        const rightOrder = chars.length - 1 - idx;

        return (
          <RollingSlot
            key={`slot-r${rightOrder}`}
            char={ch}
            initialChar={initialChar}
            cellHeight={cellHeight}
            textStyle={glyphTextStyle}
            instant={instant}
            delayMs={Math.min(rightOrder * 14, 110)}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
  },
  slotWindow: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  slotGlyph: {
    textAlign: 'center',
    ...(Platform.OS === 'android'
      ? { includeFontPadding: false, textAlignVertical: 'center' }
      : {}),
  },
  separatorChar: {
    ...(Platform.OS === 'android'
      ? { includeFontPadding: false, textAlignVertical: 'center' }
      : {}),
  },
});
