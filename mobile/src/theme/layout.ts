/**
 * Points de rupture de la mise en page. Téléphone : une colonne et onglets en bas.
 * Grand écran (ordinateur, tablette paysage) : barre latérale fixe et colonne centrale.
 */
import { useWindowDimensions } from 'react-native';

export const breakpoints = { medium: 720, wide: 1000 };
export const contentWidth = { narrow: 480, reading: 760, wide: 1120 };
export const sidebarWidth = 272;

export function useLayout() {
  const { width } = useWindowDimensions();
  return { width, medium: width >= breakpoints.medium, wide: width >= breakpoints.wide };
}
