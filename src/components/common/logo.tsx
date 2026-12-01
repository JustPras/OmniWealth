import React from 'react';
import { StyleProp, View, ViewStyle, ImageStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme, isDarkTheme } from '../../theme/tokens';

export type LogoVariant = 'adaptive' | 'app-icon' | 'mark' | 'white' | 'black' | 'dark' | 'light';

export interface LogoIconProps {
  size?: number;
  variant?: LogoVariant;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
}

/**
 * OmniWealth Asset Convergence Nexus Logo (Vector SVG)
 * Dynamically matches Apple HIG system accent (#007AFF / #0A84FF) and surface foregrounds.
 */
export const LogoIcon: React.FC<LogoIconProps> = ({
  size = 48,
  variant = 'adaptive',
  style,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);

  const isAppIcon = variant === 'app-icon';

  let accentColor: string = theme.tint;
  let wingPrimary: string = theme.text;
  let wingSecondary = isDark ? 'rgba(255, 255, 255, 0.85)' : 'rgba(28, 28, 30, 0.82)';

  if (variant === 'white' || variant === 'dark' || isAppIcon) {
    accentColor = '#0A84FF';
    wingPrimary = '#FFFFFF';
    wingSecondary = 'rgba(255, 255, 255, 0.86)';
  } else if (variant === 'black' || variant === 'light') {
    accentColor = '#007AFF';
    wingPrimary = '#000000';
    wingSecondary = 'rgba(28, 28, 30, 0.82)';
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: isAppIcon ? size * 0.22 : 0,
          overflow: isAppIcon ? 'hidden' : 'visible',
          backgroundColor: isAppIcon ? '#000000' : 'transparent',
          borderWidth: isAppIcon ? 1 : 0,
          borderColor: isAppIcon ? 'rgba(255, 255, 255, 0.14)' : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Svg
        viewBox={isAppIcon ? '96 96 832 832' : '220 220 584 584'}
        width={size}
        height={size}
      >
        {/* Center Nexus Donut */}
        <Path
          d="M 511.5 439.5 A 72 72 0 1 0 511.5 583.5 A 72 72 0 1 0 511.5 439.5 Z M 511.5 476.5 A 35 35 0 1 1 511.5 546.5 A 35 35 0 1 1 511.5 476.5 Z"
          fill={accentColor}
          fillRule="evenodd"
        />
        {/* Bottom Convergence Arc */}
        <Path
          d="M 647.2 728.6 A 256 256 0 0 1 375.8 728.6 L 413.7 667.9 A 184.5 184.5 0 0 0 609.3 667.9 Z"
          fill={accentColor}
        />
        {/* Upper Left Wing */}
        <Path
          d="M 482 257.2 L 482 329.4 A 184.5 184.5 0 0 0 384.5 645.3 L 335.3 697.2 A 256 256 0 0 1 482 257.2 Z"
          fill={wingPrimary}
        />
        {/* Upper Right Wing */}
        <Path
          d="M 541 329.4 L 541 257.2 A 256 256 0 0 1 687.7 697.2 L 638.5 645.3 A 184.5 184.5 0 0 0 541 329.4 Z"
          fill={wingSecondary}
        />
      </Svg>
    </View>
  );
};

export default LogoIcon;
