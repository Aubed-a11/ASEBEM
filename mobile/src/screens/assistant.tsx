/**
 * Assistant ASEBEM (maquette 7). Réponses tirées des textes officiels, avec sources et
 * checklists. Présentation sobre : pas d'icône de robot ni d'effet « IA ».
 */
import React, { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Banner, Card, Icon, Pill, Screen, Text } from '../components/ui';
import { AI_SUGGESTIONS, looksLikeDistress } from '../domain/services';
import { showError } from '../lib/hooks';
import type { AppStackParams } from '../navigation/types';
import type { AIMessage } from '../domain/types';

type Nav = NativeStackNavigationProp<AppStackParams>;

export function AssistantScreen() {
  const { p } = useTheme();
  const nav = useNavigation<Nav>();
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState('');
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [distress, setDistress] = useState(false);
  const list = useRef<FlatList<AIMessage>>(null);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setDistress(looksLikeDistress(q));
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'user', content: q, sources: [], createdAt: new Date().toISOString() }]);
    setBusy(true);
    setStreaming('');
    try {
      const r = await api.askAI(conversationId, q, (chunk) => setStreaming((s) => s + chunk));
      setConversationId(r.conversationId);
      setRemaining(r.remaining);
      setMessages((m) => [...m, r.message]);
    } catch (e) {
      showError(e, 'Assistant indisponible');
    } finally {
      setStreaming('');
      setBusy(false);
    }
  };

  const toggle = (msgId: string, idx: number) =>
    setMessages((ms) => ms.map((m) => (m.id === msgId && m.checklist ? { ...m, checklist: m.checklist.map((c, i) => (i === idx ? { ...c, done: !c.done } : c)) } : m)));

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 }}>
          <Text variant="screenTitle">Assistant</Text>
          <Text variant="caption">Réponses issues des textes officiels de l’ASEBEM, sources à l’appui.{remaining !== null ? ` ${remaining} questions restantes aujourd’hui.` : ''}</Text>
        </View>
        {distress && (
          <View style={{ paddingHorizontal: 20 }}>
            <Banner tone="danger" title="Vous n’êtes pas seul·e" body="La cellule d’écoute vous répond en toute confidentialité. En cas de danger, appelez le 19 ou le 15." action="Ouvrir la cellule d’écoute" onAction={() => nav.navigate('ListeningCell')} />
          </View>
        )}
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ padding: 20, paddingBottom: 12, flexGrow: 1 }}
          ListEmptyComponent={
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <Text variant="sectionTitle" style={{ marginBottom: space.md }}>Que voulez-vous savoir ?</Text>
              <View style={{ gap: 8 }}>
                {AI_SUGGESTIONS.map((s) => (
                  <Card key={s} onPress={() => void ask(s)} style={{ paddingVertical: 12 }}>
                    <Text variant="bodySmall">{s}</Text>
                  </Card>
                ))}
              </View>
              <Text variant="caption" style={{ marginTop: space.lg }}>
                L’assistant n’invente ni montant, ni date, ni contact. Il ne donne pas d’avis médical, juridique ou financier personnel. Votre nom et votre matricule ne sont jamais transmis.
              </Text>
            </View>
          }
          ListFooterComponent={streaming ? <AnswerBubble content={streaming} /> : busy ? <Text variant="caption">Recherche dans les textes officiels…</Text> : null}
          renderItem={({ item }) =>
            item.role === 'user' ? (
              <View style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: p.gold, borderRadius: radius.card, borderTopRightRadius: 6, padding: 12, marginBottom: space.md }}>
                <Text color={p.onGold}>{item.content}</Text>
              </View>
            ) : (
              <AnswerBubble content={item.content} message={item} onToggle={(i) => toggle(item.id, i)} onRate={(r) => void api.rateAI(item.id, r)} />
            )
          }
        />
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, backgroundColor: p.bgBar, borderTopWidth: 1, borderTopColor: p.line }}>
          <View style={{ flex: 1, backgroundColor: p.surface, borderRadius: 22, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' }}>
            <TextInput value={input} onChangeText={setInput} placeholder="Posez votre question" placeholderTextColor={p.text3} multiline accessibilityLabel="Votre question"
              style={{ color: p.text, fontFamily: fonts.body, fontSize: 15, maxHeight: 110, paddingVertical: 10 }} />
          </View>
          <Pressable onPress={() => void ask(input)} disabled={busy || !input.trim()} accessibilityRole="button" accessibilityLabel="Envoyer la question"
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center', opacity: busy || !input.trim() ? 0.5 : 1 }}>
            <Icon name="arrow-up" size={20} color={p.onGold} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function AnswerBubble({ content, message, onToggle, onRate }: { content: string; message?: AIMessage; onToggle?: (i: number) => void; onRate?: (r: 'useful' | 'not_useful') => void }) {
  const { p } = useTheme();
  const [rated, setRated] = useState<string | null>(null);
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '92%', backgroundColor: p.surface, borderRadius: radius.card, borderTopLeftRadius: 6, padding: 14, marginBottom: space.md, borderWidth: 1, borderColor: p.line }}>
      <Text>{content}</Text>
      {message?.checklist && (
        <View style={{ marginTop: space.md, gap: 4 }}>
          <Text variant="label">À faire</Text>
          {message.checklist.map((c, i) => (
            <Pressable key={c.label} onPress={() => onToggle?.(i)} accessibilityRole="checkbox" accessibilityState={{ checked: c.done }} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 36 }}>
              <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: c.done ? p.green : p.line2, backgroundColor: c.done ? p.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {c.done && <Icon name="check" size={13} color={p.onGold} />}
              </View>
              <Text variant="bodySmall" color={c.done ? p.text3 : p.text} style={c.done ? { textDecorationLine: 'line-through' } : undefined}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {message && message.sources.length > 0 && (
        <View style={{ marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: p.line }}>
          <Text variant="label" style={{ marginBottom: 4 }}>Sources</Text>
          {message.sources.map((s) => (
            <View key={s.documentId} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 2 }}>
              <Icon name="file-text" size={13} color={p.gold} />
              <Text variant="caption" color={p.text2}>{s.title}</Text>
            </View>
          ))}
        </View>
      )}
      {message && onRate && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: space.md }}>
          <Pill label="Utile" active={rated === 'useful'} onPress={() => { setRated('useful'); onRate('useful'); }} />
          <Pill label="Pas utile" active={rated === 'not_useful'} onPress={() => { setRated('not_useful'); onRate('not_useful'); }} />
        </View>
      )}
    </View>
  );
}
