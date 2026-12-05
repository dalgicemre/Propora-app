import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

/**
 * Semantic icon registry: SF Symbols on iOS, Material Symbols on Android and web.
 * Screens use these semantic names so icons stay consistent app-wide.
 */
export const ICONS = {
  home: { ios: 'house', android: 'home', web: 'home' },
  discover: { ios: 'safari', android: 'travel_explore', web: 'travel_explore' },
  analyze: { ios: 'chart.xyaxis.line', android: 'query_stats', web: 'query_stats' },
  portfolio: { ios: 'building.2', android: 'domain', web: 'domain' },
  profile: { ios: 'person.crop.circle', android: 'person', web: 'person' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  remove: { ios: 'minus', android: 'remove', web: 'remove' },
  photo: { ios: 'photo', android: 'image', web: 'image' },
  sync: { ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' },
  external: { ios: 'arrow.up.right.square', android: 'open_in_new', web: 'open_in_new' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  circle: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  checkBox: { ios: 'checkmark.square.fill', android: 'check_box', web: 'check_box' },
  checkBoxEmpty: { ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  chevronUp: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  trendingUp: { ios: 'arrow.up.right', android: 'trending_up', web: 'trending_up' },
  trendingDown: { ios: 'arrow.down.right', android: 'trending_down', web: 'trending_down' },
  calculator: { ios: 'function', android: 'calculate', web: 'calculate' },
  compare: { ios: 'arrow.left.arrow.right', android: 'compare_arrows', web: 'compare_arrows' },
  bookmark: { ios: 'bookmark', android: 'bookmark_border', web: 'bookmark_border' },
  bookmarkFilled: { ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  notifications: { ios: 'bell', android: 'notifications', web: 'notifications' },
  help: { ios: 'questionmark.circle', android: 'help', web: 'help' },
  lock: { ios: 'lock', android: 'lock', web: 'lock' },
  document: { ios: 'doc.text', android: 'description', web: 'description' },
  payments: { ios: 'banknote', android: 'payments', web: 'payments' },
  bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance' },
  globe: { ios: 'globe', android: 'public', web: 'public' },
  currency: { ios: 'dollarsign.arrow.circlepath', android: 'currency_exchange', web: 'currency_exchange' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  error: { ios: 'exclamationmark.octagon', android: 'error', web: 'error' },
  insights: { ios: 'sparkles', android: 'insights', web: 'insights' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  delete: { ios: 'trash', android: 'delete', web: 'delete' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  print: { ios: 'printer', android: 'print', web: 'print' },
  download: { ios: 'arrow.down.doc', android: 'download', web: 'download' },
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  learn: { ios: 'graduationcap', android: 'school', web: 'school' },
  idea: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
  premium: { ios: 'crown', android: 'workspace_premium', web: 'workspace_premium' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  language: { ios: 'character.bubble', android: 'language', web: 'language' },
  appearance: { ios: 'circle.lefthalf.filled', android: 'dark_mode', web: 'dark_mode' },
  verified: { ios: 'checkmark.seal', android: 'verified', web: 'verified' },
  tune: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  pieChart: { ios: 'chart.pie', android: 'pie_chart', web: 'pie_chart' },
  lineChart: { ios: 'chart.line.uptrend.xyaxis', android: 'show_chart', web: 'show_chart' },
  barChart: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
  receipt: { ios: 'list.bullet.rectangle', android: 'receipt_long', web: 'receipt_long' },
  agent: { ios: 'person.text.rectangle', android: 'real_estate_agent', web: 'real_estate_agent' },
  savings: { ios: 'banknote', android: 'savings', web: 'savings' },
  flag: { ios: 'flag', android: 'flag', web: 'flag' },
  shield: { ios: 'shield', android: 'shield', web: 'shield' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  apartment: { ios: 'building', android: 'apartment', web: 'apartment' },
  house: { ios: 'house', android: 'house', web: 'house' },
  villa: { ios: 'house.lodge', android: 'villa', web: 'villa' },
  commercial: { ios: 'building.2.crop.circle', android: 'business', web: 'business' },
  office: { ios: 'briefcase', android: 'work', web: 'work' },
  retail: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  land: { ios: 'leaf', android: 'landscape', web: 'landscape' },
  schedule: { ios: 'clock', android: 'schedule', web: 'schedule' },
  star: { ios: 'star', android: 'star', web: 'star' },
  parking: { ios: 'parkingsign.circle', android: 'local_parking', web: 'local_parking' },
  bed: { ios: 'bed.double', android: 'bed', web: 'bed' },
  area: { ios: 'square.dashed', android: 'square_foot', web: 'square_foot' },
  location: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  micOff: { ios: 'mic.slash', android: 'mic_off', web: 'mic_off' },
  stop: { ios: 'stop.fill', android: 'stop', web: 'stop' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  metro: { ios: 'tram.fill', android: 'subway', web: 'subway' },
  similar: { ios: 'square.stack.3d.up', android: 'layers', web: 'layers' },
} as const satisfies Record<string, SymbolName>;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  readonly name: IconName;
  readonly size?: number;
  readonly color?: ColorValue;
  readonly style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 20, color, style }: IconProps) {
  const { colors } = useTheme();
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color ?? colors.text}
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
