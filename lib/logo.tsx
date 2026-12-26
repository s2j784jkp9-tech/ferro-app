import Svg, { G, Mask, Path, Rect } from 'react-native-svg';
import { C } from './theme';

const DIGITS = [[113.5, 'M-8 -5A8 8 0 1 1 6.4 -.2L-8 13H8'], [142.5, 'M-8 -5A8 8 0 0 1 8 -5V5A8 8 0 0 1 -8 5Z']] as const;
const GRIPS = ['M188.41 111.05A62 62 0 0 0 178.79 89.44', 'M77.21 89.44A62 62 0 0 0 67.59 111.05'];
const LANES = [[36, 139, 184, C.swim], [52, 173, 69, C.food], [135, 173, 69, C.food], [90, 207, 76, C.recovery]] as const;

/**
 * Half a 20 kg plate over pool lanes: coral for gym, blue for swimming, yellow for food, green for recovery.
 * The number, grips and hub are cut out. The artwork for the icon and opening screen is in assets/.
 */
export const Logo = ({ size = 96 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 256 256">
    <Mask id="plate" maskUnits="userSpaceOnUse" x={0} y={0} width={256} height={256}>
      <Rect width={256} height={256} fill="#fff" />
      <Path d="M104 125A24 24 0 0 1 152 125V130H104Z" fill="#000" />
      <G fill="none" stroke="#000" strokeLinecap="round" strokeLinejoin="round">
        {DIGITS.map(([x, d]) => <Path key={x} d={d} strokeWidth={7.6} transform={`translate(${x} 64) scale(1.12)`} />)}
        {GRIPS.map((d) => <Path key={d} d={d} strokeWidth={15} />)}
      </G>
    </Mask>
    <Path d="M32 125A96 96 0 0 1 224 125Z" fill={C.gym} mask="url(#plate)" />
    {LANES.map(([x, y, w, color]) => <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={20} rx={10} fill={color} />)}
  </Svg>
);
