/**
 * Composants de messagerie partagés par les canaux et les messages privés :
 * bulle (moi / autre / officiel), carte de sondage, feuille d'actions, zone de saisie.
 */
import React, { useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Avatar, Icon, OfficialMark, Text } from './ui';
import { RULES } from '../domain/rules';
import { relativeTime } from '../domain/services';
import type { Message, ReactionEmoji } from '../domain/types';

export function MessageBubble({
  msg, mine, showAuthor, onLongPress, onVote, onReact, replyTo,
}: {
  msg: Message; mine: boolean; showAuthor: boolean; onLongPress: () => void; onVote?: (optionId: string) => void; onReact: (e: ReactionEmoji) => void; replyTo?: Message;
}) {
  const { p } = useTheme();
  const official = msg.author.isOfficial;
  const muted = !!msg.deletedAt || msg.hiddenByModeration;
  const bg = mine ? p.gold : official ? p.surface2 : p.surface;
  const fg = mine ? p.onGold : p.text;
  const reactions = Object.entries(msg.reactions).filter(([, n]) => (n ?? 0) > 0) as [ReactionEmoji, number][];

  return (
    <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', marginVertical: 3, paddingHorizontal: 12 }}>
      {!mine && <View style={{ width: 34, marginRight: 6 }}>{showAuthor && <Avatar name={msg.author.fullName} size={32} />}</View>}
      <View style={{ maxWidth: '80%' }}>
        {showAuthor && !mine && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3, marginLeft: 4 }}>
            <Text variant="caption" color={official ? p.gold : p.text2} style={{ fontFamily: fonts.bodySemi }}>{msg.author.fullName}</Text>
            {official && <OfficialMark />}
            <Text variant="caption" style={{ marginLeft: 6 }}>{msg.author.city}</Text>
          </View>
        )}
        <Pressable
          onLongPress={onLongPress}
          delayLongPress={300}
          accessibilityRole="button"
          accessibilityHint="Appui long pour réagir, répondre ou signaler"
          accessibilityLabel={`${msg.author.fullName} : ${msg.body}`}
          style={{
            backgroundColor: bg, borderRadius: radius.card, paddingHorizontal: 14, paddingVertical: 10,
            borderTopLeftRadius: !mine && showAuthor ? 6 : radius.card, borderTopRightRadius: mine ? 6 : radius.card,
            borderWidth: official && !mine ? 1 : 0, borderColor: p.gold + '66',
          }}
        >
          {replyTo && (
            <View style={{ borderLeftWidth: 3, borderLeftColor: mine ? p.onGold : p.gold, paddingLeft: 8, marginBottom: 6, opacity: 0.8 }}>
              <Text variant="caption" color={fg} style={{ fontFamily: fonts.bodySemi }}>{replyTo.author.fullName}</Text>
              <Text variant="caption" color={fg} numberOfLines={1}>{replyTo.body}</Text>
            </View>
          )}
          {msg.isPinned && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
              <Icon name="bookmark" size={12} color={mine ? p.onGold : p.gold} />
              <Text variant="caption" color={mine ? p.onGold : p.gold}>Épinglé</Text>
            </View>
          )}
          {msg.poll ? (
            <PollCard msg={msg} onVote={onVote} mine={mine} />
          ) : (
            <Text color={muted ? (mine ? p.onGold : p.text3) : fg} style={muted ? { fontStyle: 'italic' } : undefined}>{msg.body}</Text>
          )}
          {msg.attachments.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <Icon name={a.kind === 'image' ? 'image' : a.kind === 'video' ? 'film' : a.kind === 'audio' ? 'mic' : 'file-text'} size={14} color={fg} />
              <Text variant="caption" color={fg}>{a.name ?? a.kind}{a.durationSec ? ` · ${a.durationSec} s` : ''}</Text>
            </View>
          ))}
          <Text variant="caption" color={mine ? p.onGold : p.text3} style={{ marginTop: 4, alignSelf: 'flex-end', opacity: 0.8 }}>
            {relativeTime(msg.createdAt)}{msg.editedAt ? ' · modifié' : ''}
          </Text>
        </Pressable>
        {reactions.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4, justifyContent: mine ? 'flex-end' : 'flex-start' }}>
            {reactions.map(([e, n]) => (
              <Pressable key={e} onPress={() => onReact(e)} accessibilityRole="button" accessibilityLabel={`${e} ${n}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, minHeight: 28, borderRadius: radius.pill, backgroundColor: msg.myReactions.includes(e) ? p.gold + '33' : p.surface, borderWidth: 1, borderColor: msg.myReactions.includes(e) ? p.gold : p.line }}>
                <Text variant="caption" color={p.text}>{e}</Text>
                <Text variant="caption">{n}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function PollCard({ msg, onVote, mine }: { msg: Message; onVote?: (id: string) => void; mine: boolean }) {
  const { p } = useTheme();
  const poll = msg.poll!;
  const total = poll.options.reduce((s, o) => s + o.votes, 0) || 1;
  const closed = !!poll.closesAt && new Date(poll.closesAt) < new Date();
  const fg = mine ? p.onGold : p.text;
  return (
    <View style={{ minWidth: 220 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Icon name="bar-chart-2" size={14} color={mine ? p.onGold : p.gold} />
        <Text variant="caption" color={mine ? p.onGold : p.gold}>Sondage{poll.isAnonymous ? ' anonyme' : ''}{closed ? ' · clos' : ''}</Text>
      </View>
      <Text color={fg} style={{ fontFamily: fonts.bodySemi, marginBottom: 8 }}>{poll.question}</Text>
      {poll.options.map((o) => {
        const pct = Math.round((o.votes / total) * 100);
        const chosen = poll.myVote === o.id;
        return (
          <Pressable key={o.id} disabled={closed || !onVote} onPress={() => onVote?.(o.id)} accessibilityRole="button" accessibilityState={{ selected: chosen }} accessibilityLabel={`${o.label}, ${pct} %`}
            style={{ marginBottom: 6, borderRadius: 12, overflow: 'hidden', borderWidth: 1.5, borderColor: chosen ? (mine ? p.onGold : p.gold) : 'transparent', backgroundColor: mine ? '#00000014' : p.bg }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: mine ? '#00000022' : p.gold + '33' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, minHeight: 40, alignItems: 'center' }}>
              <Text variant="bodySmall" color={fg}>{o.label}</Text>
              <Text variant="caption" color={fg}>{pct} %</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface MessageAction {
  label: string;
  icon: React.ComponentProps<typeof Icon>['name'];
  onPress: () => void;
  danger?: boolean;
}

export function ActionSheet({ visible, onClose, actions, onReact }: { visible: boolean; onClose: () => void; actions: MessageAction[]; onReact?: (e: ReactionEmoji) => void }) {
  const { p } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: p.overlay }} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={{ backgroundColor: p.bgBar, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36 }}>
        {onReact && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.lg }}>
            {RULES.REACTIONS.map((e) => (
              <Pressable key={e} onPress={() => { onReact(e); onClose(); }} accessibilityRole="button" accessibilityLabel={`Réagir ${e}`}
                style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: p.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 24 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {actions.map((a) => (
          <Pressable key={a.label} onPress={() => { onClose(); a.onPress(); }} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50 }}>
            <Icon name={a.icon} size={20} color={a.danger ? p.red : p.text} />
            <Text color={a.danger ? p.red : p.text}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

export function Composer({
  onSend, disabledReason, placeholder = 'Écrire un message…', replyTo, onCancelReply, onTyping, allowPoll, onCreatePoll, slowWait,
}: {
  onSend: (text: string) => Promise<void>; disabledReason?: string | null; placeholder?: string; replyTo?: Message | null; onCancelReply?: () => void;
  onTyping?: () => void; allowPoll?: boolean; onCreatePoll?: () => void; slowWait?: number;
}) {
  const { p } = useTheme();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  if (disabledReason) {
    return (
      <View style={{ padding: 14, backgroundColor: p.bgBar, borderTopWidth: 1, borderTopColor: p.line, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icon name="lock" size={16} color={p.text3} />
        <Text variant="bodySmall" color={p.text2} style={{ flex: 1 }}>{disabledReason}</Text>
      </View>
    );
  }
  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    if (body.length > RULES.MESSAGE_MAX_CHARS) return Alert.alert('Message trop long', `${RULES.MESSAGE_MAX_CHARS} caractères maximum.`);
    setSending(true);
    try {
      await onSend(body);
      setText('');
    } finally {
      setSending(false);
    }
  };
  return (
    <View style={{ backgroundColor: p.bgBar, borderTopWidth: 1, borderTopColor: p.line, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10 }}>
      {replyTo && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingBottom: 6 }}>
          <Icon name="corner-up-left" size={14} color={p.gold} />
          <Text variant="caption" numberOfLines={1} style={{ flex: 1 }}>Réponse à {replyTo.author.fullName} : {replyTo.body}</Text>
          <Pressable onPress={onCancelReply} accessibilityLabel="Annuler la réponse" hitSlop={10}><Icon name="x" size={16} color={p.text3} /></Pressable>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {allowPoll && (
          <Pressable onPress={onCreatePoll} accessibilityRole="button" accessibilityLabel="Créer un sondage" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bar-chart-2" color={p.text2} />
          </Pressable>
        )}
        <View style={{ flex: 1, backgroundColor: p.surface, borderRadius: 22, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' }}>
          <TextInput
            value={text}
            onChangeText={(t) => { setText(t); onTyping?.(); }}
            placeholder={slowWait ? `Mode lent : ${slowWait} s` : placeholder}
            placeholderTextColor={p.text3}
            multiline
            maxLength={RULES.MESSAGE_MAX_CHARS}
            accessibilityLabel="Message"
            style={{ color: p.text, fontFamily: fonts.body, fontSize: 15, maxHeight: 120, paddingVertical: 10 }}
          />
        </View>
        {text.trim() ? (
          <Pressable onPress={send} disabled={sending || !!slowWait} accessibilityRole="button" accessibilityLabel="Envoyer"
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center', opacity: sending || slowWait ? 0.5 : 1 }}>
            <Icon name="send" size={18} color={p.onGold} />
          </Pressable>
        ) : (
          <Pressable onPress={() => Alert.alert('Message vocal', 'Maintenez pour enregistrer (2 minutes maximum). Disponible avec le backend réel.')} accessibilityRole="button" accessibilityLabel="Message vocal"
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mic" size={18} color={p.text} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
