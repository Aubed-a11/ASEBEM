/**
 * Stories (maquette 6) : lecture et création. Aucune animation : passage manuel
 * d'une story à l'autre par appui à gauche ou à droite.
 */
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Avatar, Button, Field, Header, Icon, IconButton, OfficialMark, Pill, Screen, Text } from '../components/ui';
import { STORY_BACKGROUNDS, validateStory } from '../domain/social';
import { relativeTime } from '../domain/services';
import { showError } from '../lib/hooks';
import type { AppScreen } from '../navigation/types';
import type { StoryVisibility } from '../domain/types';

export function StoryViewerScreen({ route, navigation }: AppScreen<'StoryViewer'>) {
  const { p } = useTheme();
  const me = useSession((s) => s.me)!;
  const qc = useQueryClient();
  const { stories } = route.params;
  const [index, setIndex] = useState(route.params.startIndex);
  const story = stories[index];

  useEffect(() => {
    if (story && !story.viewedByMe) void api.viewStory(story.id).then(() => qc.invalidateQueries({ queryKey: ['stories'] }));
  }, [story?.id]);
  if (!story) return null;

  const next = () => (index < stories.length - 1 ? setIndex(index + 1) : navigation.goBack());
  const prev = () => index > 0 && setIndex(index - 1);
  const mine = story.author.id === me.user.id;

  return (
    <View style={{ flex: 1, backgroundColor: story.background ?? p.bg }}>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingTop: 54 }}>
        {stories.map((s, i) => <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= index ? '#FFFFFF' : '#FFFFFF55' }} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
        <Avatar name={story.author.fullName} size={36} />
        <Text color="#fff" style={{ fontFamily: fonts.bodySemi }}>{story.author.fullName}</Text>
        {story.isOfficial && <OfficialMark />}
        <Text variant="caption" color="#FFFFFFCC">{relativeTime(story.createdAt)}</Text>
        <View style={{ flex: 1 }} />
        <IconButton icon="x" label="Fermer" color="#fff" onPress={navigation.goBack} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <Pressable style={{ flex: 1 }} onPress={prev} accessibilityLabel="Story précédente" />
        <Pressable style={{ flex: 2 }} onPress={next} accessibilityLabel="Story suivante" />
      </View>
      <View style={{ position: 'absolute', left: 24, right: 24, top: '35%' }} pointerEvents="none">
        <Text variant="hero" color={story.background === '#F5D547' || story.background === '#E3B04B' ? '#0A1626' : '#FFFFFF'} style={{ textAlign: 'center', fontSize: 34, lineHeight: 40 }}>
          {story.text ?? ''}
        </Text>
      </View>
      <View style={{ padding: 16, paddingBottom: 40, gap: 10 }}>
        {story.ctaLabel && story.ctaLink && (
          <Button title={story.ctaLabel} onPress={() => void Linking.openURL(story.ctaLink!)} />
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {mine ? (
            <Button title={`${story.viewCount ?? 0} vue${(story.viewCount ?? 0) > 1 ? 's' : ''}`} icon="eye" variant="secondary" small style={{ flex: 1, backgroundColor: '#00000033' }}
              onPress={async () => { try { const v = await api.storyViewers(story.id); showError(new Error(v.map((x) => x.fullName).join('\n') || 'Personne pour l’instant.'), 'Vues'); } catch (e) { showError(e); } }} />
          ) : (
            <Button title="Répondre en privé" icon="message-circle" variant="secondary" small style={{ flex: 1, backgroundColor: '#00000033' }}
              onPress={() => navigation.navigate('MemberProfile', { matricule: story.author.matricule })} />
          )}
          {!mine && <IconButton icon="flag" label="Signaler la story" color="#fff" onPress={() => navigation.navigate('Report', { target: 'story', targetId: story.id, preview: story.text })} />}
        </View>
      </View>
    </View>
  );
}

export function StoryCreateScreen({ navigation }: AppScreen<'StoryCreate'>) {
  const { p } = useTheme();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [bg, setBg] = useState(STORY_BACKGROUNDS[0]);
  const [visibility, setVisibility] = useState<StoryVisibility>('all');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    const err = validateStory('text', { text });
    if (err) return showError(new Error(err));
    setLoading(true);
    try {
      await api.createStory({ kind: 'text', text: text.trim(), background: bg, visibility });
      void qc.invalidateQueries({ queryKey: ['stories'] });
      navigation.goBack();
    } catch (e) {
      showError(e, 'Story refusée');
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Nouvelle story" onBack={navigation.goBack} />
      <View style={{ height: 260, borderRadius: radius.cardLg, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', padding: 24, marginBottom: space.lg }}>
        <Text variant="sectionTitle" color={bg === '#F5D547' || bg === '#E3B04B' ? '#0A1626' : '#FFFFFF'} style={{ textAlign: 'center', fontSize: 24, lineHeight: 30 }}>
          {text || 'Votre texte ici'}
        </Text>
      </View>
      <Field label="Texte" value={text} onChangeText={setText} maxLength={200} />
      <Text variant="label" style={{ marginBottom: 6 }}>Fond</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: space.lg }}>
        {STORY_BACKGROUNDS.map((c) => (
          <Pressable key={c} onPress={() => setBg(c)} accessibilityRole="button" accessibilityState={{ selected: bg === c }} accessibilityLabel={`Couleur ${c}`}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: bg === c ? 3 : 1, borderColor: bg === c ? p.text : p.line }} />
        ))}
      </View>
      <Text variant="label" style={{ marginBottom: 6 }}>Visible par</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
        <Pill label="Tous les membres" active={visibility === 'all'} onPress={() => setVisibility('all')} />
        <Pill label="Ma ville" active={visibility === 'city'} onPress={() => setVisibility('city')} />
        <Pill label="Mes contacts" active={visibility === 'contacts'} onPress={() => setVisibility('contacts')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space.lg }}>
        <Icon name="clock" size={14} color={p.text3} />
        <Text variant="caption">Disparaît automatiquement après 24 heures.</Text>
      </View>
      <Button title="Publier" onPress={submit} loading={loading} />
    </Screen>
  );
}
