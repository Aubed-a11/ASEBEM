/**
 * Dans le navigateur, Alert de React Native ne fait rien. On le remplace par les boîtes du
 * navigateur : message simple, confirmation (bouton annuler + action) et saisie de texte.
 */
import { Alert, type AlertButton } from 'react-native';

type Btn = AlertButton & { style?: 'default' | 'cancel' | 'destructive' };

Alert.alert = (title: string, message?: string, buttons?: Btn[]) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  const cancel = (buttons ?? []).find((b) => b.style === 'cancel');
  if (actions.length === 0) {
    window.alert(text);
    buttons?.[0]?.onPress?.();
    return;
  }
  if (window.confirm(text)) actions[actions.length - 1].onPress?.();
  else cancel?.onPress?.();
};

Alert.prompt = (title: string, message?: string, callbackOrButtons?: ((text: string) => void) | Btn[], _type?: unknown, defaultValue?: string) => {
  const value = window.prompt([title, message].filter(Boolean).join('\n\n'), defaultValue ?? '');
  if (value === null) return;
  if (typeof callbackOrButtons === 'function') callbackOrButtons(value);
  else (callbackOrButtons ?? []).filter((b) => b.style !== 'cancel').pop()?.onPress?.(value as never);
};
