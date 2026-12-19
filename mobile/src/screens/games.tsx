/**
 * Jeux (maquette 8) : quiz du jour, Adji, pronostics, classements, Coupe des villes.
 * Tous les calculs de points et la validité des coups sont faits côté serveur.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, type AdjiGame, type QuizAnswerResult } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Banner, Button, Card, EmptyState, Field, Header, Icon, Pill, Row, Screen, SectionHeader, Skeleton, Text } from '../components/ui';
import * as Adji from '../domain/adji';
import { RULES } from '../domain/rules';
import { BADGES, predictionOpen } from '../domain/gamification';
import { formatLocal } from '../domain/services';
import { showError, useInterval, useRealtime } from '../lib/hooks';
import type { AppScreen, AppStackParams } from '../navigation/types';

type Nav = NativeStackNavigationProp<AppStackParams>;

export function GamesScreen() {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const can = useSession((s) => s.can);
  const points = useQuery({ queryKey: ['points'], queryFn: api.myPoints.bind(api), enabled: can('play_games') });
  const cup = useQuery({ queryKey: ['cityCup'], queryFn: api.cityCup.bind(api), enabled: can('play_games') });
  const quiz = useQuery({ queryKey: ['quiz'], queryFn: api.getQuizToday.bind(api), enabled: can('play_games') });

  if (!can('play_games')) {
    return <Screen><Text variant="screenTitle">Jeux</Text><EmptyState icon="award" title="Réservé aux membres" body="Réglez votre cotisation pour jouer et faire gagner votre ville." action="Régler" onAction={() => nav.navigate('Payment')} /></Screen>;
  }
  return (
    <Screen refreshing={points.isFetching} onRefresh={() => { void points.refetch(); void cup.refetch(); void quiz.refetch(); }}>
      <Text variant="screenTitle">Jeux</Text>
      <Card style={{ marginTop: space.lg, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text variant="label">Mes points ce mois</Text>
          <Text variant="hero" color={p.gold}>{points.data?.seasonPoints ?? 0}</Text>
          <Text variant="caption">{points.data?.cityRank ? `${points.data.cityRank}e de ma ville` : 'Pas encore classé'} · {points.data?.totalPoints ?? 0} au total</Text>
        </View>
        <Button title="Classement" variant="secondary" small onPress={() => nav.navigate('Leaderboard')} />
      </Card>

      <SectionHeader title="À jouer" />
      <Card style={{ marginBottom: space.md }} onPress={() => nav.navigate('Quiz')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <GameIcon name="help-circle" color={p.gold} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>Quiz du jour</Text>
            <Text variant="caption">{quiz.data?.alreadyPlayed ? `Joué aujourd’hui : ${quiz.data.score}/10` : '10 questions, 20 secondes chacune, une partie par jour'}</Text>
          </View>
          <Icon name="chevron-right" color={p.text3} />
        </View>
      </Card>
      <Card style={{ marginBottom: space.md }} onPress={() => nav.navigate('Adji')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <GameIcon name="grid" color={p.green} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>Adji en ligne</Text>
            <Text variant="caption">L’awalé béninois à deux. 20 points par victoire.</Text>
          </View>
          <Icon name="chevron-right" color={p.text3} />
        </View>
      </Card>
      <Card style={{ marginBottom: space.md }} onPress={() => nav.navigate('Predictions')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <GameIcon name="target" color={p.red} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>Pronostics Football Cup</Text>
            <Text variant="caption">30 points pour le score exact, 10 pour le bon vainqueur.</Text>
          </View>
          <Icon name="chevron-right" color={p.text3} />
        </View>
      </Card>

      <SectionHeader title="Coupe des villes" />
      <Text variant="caption" style={{ marginBottom: space.md }}>Points de la saison divisés par le nombre de membres à jour de chaque ville.</Text>
      {cup.isLoading && <Skeleton height={200} />}
      {cup.data?.map((c) => (
        <View key={c.sectionId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <Text style={{ width: 28, fontFamily: fonts.bodyBold }} color={c.rank <= 3 ? p.gold : p.text3}>{c.rank}</Text>
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium }}>{c.city}</Text>
          <Text variant="caption" style={{ width: 90, textAlign: 'right' }}>{c.rawPoints.toLocaleString('fr-FR')} pts</Text>
          <Text style={{ width: 60, textAlign: 'right', fontFamily: fonts.bodySemi }} color={p.gold}>{c.normalized}</Text>
        </View>
      ))}

      {points.data && points.data.badges.length > 0 && (
        <>
          <SectionHeader title="Mes badges" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {points.data.badges.map((b) => <Pill key={b} label={BADGES[b]?.name ?? b} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

function GameIcon({ name, color }: { name: React.ComponentProps<typeof Icon>['name']; color: string }) {
  return (
    <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} color={color} />
    </View>
  );
}

// --- Quiz du jour ----------------------------------------------------------------------

export function QuizScreen({ navigation }: AppScreen<'Quiz'>) {
  const { p } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['quiz'], queryFn: api.getQuizToday.bind(api) });
  const [i, setI] = useState(0);
  const [result, setResult] = useState<QuizAnswerResult | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState<number>(RULES.QUIZ_SECONDS_PER_QUESTION);
  const [final, setFinal] = useState<number | null>(null);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    startedAt.current = Date.now();
    setLeft(RULES.QUIZ_SECONDS_PER_QUESTION);
  }, [i]);
  useInterval(() => {
    if (result || final !== null || !q.data || q.data.alreadyPlayed) return;
    const l = RULES.QUIZ_SECONDS_PER_QUESTION - Math.floor((Date.now() - startedAt.current) / 1000);
    setLeft(Math.max(0, l));
    if (l <= 0) void answer(null);
  }, 500);

  const answer = async (choice: number | null) => {
    if (!q.data || result) return;
    setPicked(choice);
    try {
      const r = await api.answerQuiz(q.data.sessionId, q.data.questions[i].id, choice, Date.now() - startedAt.current);
      setResult(r);
      if (r.correct) setScore((s) => s + 1);
      if (r.done) {
        setFinal(r.totalPoints ?? 0);
        void qc.invalidateQueries({ queryKey: ['points'] });
      }
    } catch (e) {
      showError(e);
    }
  };
  const next = () => {
    setResult(null);
    setPicked(null);
    setI((x) => x + 1);
  };

  if (!q.data) return <Screen><Header title="Quiz du jour" onBack={navigation.goBack} /><Skeleton height={300} /></Screen>;
  if (q.data.alreadyPlayed && final === null) {
    return <Screen><Header title="Quiz du jour" onBack={navigation.goBack} /><EmptyState icon="check-circle" title={`Déjà joué : ${q.data.score}/10`} body="Revenez demain pour un nouveau quiz." /></Screen>;
  }
  const question = q.data.questions[i];
  return (
    <Screen>
      <Header title={`Question ${Math.min(i + 1, 10)} sur 10`} onBack={navigation.goBack} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.md }}>
        <Text variant="caption">Score {score}</Text>
        <Text variant="caption" color={left <= 5 ? p.red : p.text3}>{left} s</Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: p.surface2, marginBottom: space.xl }}>
        <View style={{ width: `${(left / RULES.QUIZ_SECONDS_PER_QUESTION) * 100}%`, height: 6, borderRadius: 3, backgroundColor: left <= 5 ? p.red : p.gold }} />
      </View>
      <Text variant="sectionTitle" style={{ marginBottom: space.xl }}>{question.text}</Text>
      {question.choices.map((c, idx) => {
        const isCorrect = result && idx === result.correctIndex;
        const isWrong = result && picked === idx && !result.correct;
        return (
          <Pressable key={c} onPress={() => void answer(idx)} disabled={!!result} accessibilityRole="button" accessibilityState={{ selected: picked === idx }}
            style={{ minHeight: 56, borderRadius: radius.field, borderWidth: 1.5, marginBottom: space.sm, paddingHorizontal: 16, justifyContent: 'center',
              borderColor: isCorrect ? p.green : isWrong ? p.red : p.line, backgroundColor: isCorrect ? p.green + '22' : isWrong ? p.red + '22' : p.surface }}>
            <Text>{c}</Text>
          </Pressable>
        );
      })}
      {result && (
        <>
          <Banner tone={result.correct ? 'success' : 'warn'} title={result.correct ? 'Bonne réponse' : picked === null ? 'Temps écoulé' : 'Mauvaise réponse'} body={result.explanation} />
          {result.done ? (
            <Card style={{ alignItems: 'center' }}>
              <Text variant="label">Partie terminée</Text>
              <Text variant="hero" color={p.gold}>{score}/10</Text>
              <Text>+{final} points pour vous et votre ville</Text>
              <Button title="Retour aux jeux" onPress={navigation.goBack} style={{ marginTop: space.lg, alignSelf: 'stretch' }} />
            </Card>
          ) : (
            <Button title="Question suivante" onPress={next} />
          )}
        </>
      )}
    </Screen>
  );
}

// --- Adji -------------------------------------------------------------------------------

export function AdjiScreen({ navigation }: AppScreen<'Adji'>) {
  const { p } = useTheme();
  const qc = useQueryClient();
  const [game, setGame] = useState<AdjiGame | null>(null);
  const [busy, setBusy] = useState(false);
  useRealtime((e) => {
    if (e.type === 'adji.state' && game && e.data.id === game.id) setGame(e.data);
  });
  const start = async () => {
    setBusy(true);
    try {
      setGame(await api.startAdji('random'));
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  const play = async (pit: number) => {
    if (!game || busy) return;
    setBusy(true);
    try {
      const g = await api.playAdji(game.id, pit);
      setGame(g);
      if (g.state.finished) void qc.invalidateQueries({ queryKey: ['points'] });
    } catch (e) {
      showError(e, 'Coup refusé');
    } finally {
      setBusy(false);
    }
  };

  if (!game) {
    return (
      <Screen>
        <Header title="Adji" onBack={navigation.goBack} />
        <Text color={p.text2} style={{ marginBottom: space.lg }}>
          Deux rangées de six cases, quatre graines par case. Semez dans le sens inverse des aiguilles d’une montre. Si votre dernière graine tombe chez l’adversaire et y forme 2 ou 3 graines, vous les prenez. Le premier à 25 graines gagne.
        </Text>
        <Button title="Trouver un adversaire" onPress={start} loading={busy} />
        <Text variant="caption" style={{ marginTop: space.lg }}>Les points sont plafonnés à 3 parties par jour contre un même joueur.</Text>
      </Screen>
    );
  }
  const s = game.state;
  const legal = new Set(s.toMove === game.me ? Adji.legalMoves(s) : []);
  // Rangée du haut : adversaire (cases 11 à 6), rangée du bas : moi (cases 0 à 5)
  const top = [11, 10, 9, 8, 7, 6];
  const bottom = [0, 1, 2, 3, 4, 5];
  const Pit = ({ i }: { i: number }) => {
    const mine = Adji.isOwnPit(game.me, i);
    const playable = legal.has(i) && !busy;
    return (
      <Pressable onPress={() => playable && void play(i)} disabled={!playable} accessibilityRole="button" accessibilityLabel={`Case ${i + 1}, ${s.board[i]} graines${playable ? ', jouable' : ''}`}
        style={{ flex: 1, aspectRatio: 1, margin: 3, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
          backgroundColor: mine ? p.surface2 : p.surface, borderWidth: 2, borderColor: playable ? p.gold : 'transparent' }}>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18 }} color={mine ? p.text : p.text2}>{s.board[i]}</Text>
      </Pressable>
    );
  };
  const outcome = s.finished ? (s.winner === 'draw' ? 'Match nul' : s.winner === game.me ? 'Victoire' : 'Défaite') : null;
  return (
    <Screen>
      <Header title="Adji" onBack={navigation.goBack} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.md }}>
        <Text>{game.opponent.fullName.split(' ')[0]} · <Text style={{ fontFamily: fonts.bodyBold }}>{s.scores[game.me === 0 ? 1 : 0]}</Text></Text>
        <Text>Moi · <Text style={{ fontFamily: fonts.bodyBold }} color={p.gold}>{s.scores[game.me]}</Text></Text>
      </View>
      <View style={{ backgroundColor: '#5A3B1E', borderRadius: radius.cardLg, padding: 10 }}>
        <View style={{ flexDirection: 'row' }}>{top.map((i) => <Pit key={i} i={i} />)}</View>
        <View style={{ flexDirection: 'row' }}>{bottom.map((i) => <Pit key={i} i={i} />)}</View>
      </View>
      <Text variant="bodySmall" color={p.text2} style={{ textAlign: 'center', marginTop: space.md }}>
        {outcome ?? (s.toMove === game.me ? (busy ? 'Coup envoyé…' : 'À vous de jouer : touchez une case dorée.') : `${game.opponent.fullName.split(' ')[0]} réfléchit…`)}
      </Text>
      {outcome && <Button title="Nouvelle partie" onPress={() => setGame(null)} style={{ marginTop: space.lg }} />}
    </Screen>
  );
}

// --- Pronostics -------------------------------------------------------------------------

export function PredictionsScreen({ navigation }: AppScreen<'Predictions'>) {
  const { p } = useTheme();
  const q = useQuery({ queryKey: ['matches'], queryFn: api.listMatches.bind(api) });
  const [draft, setDraft] = useState<Record<string, { home: string; away: string }>>({});
  const save = async (id: string) => {
    const d = draft[id];
    if (!d) return;
    try {
      await api.predict(id, Number(d.home), Number(d.away));
      void q.refetch();
    } catch (e) {
      showError(e);
    }
  };
  return (
    <Screen>
      <Header title="Pronostics" onBack={navigation.goBack} />
      {q.data?.map((m) => {
        const open = predictionOpen(new Date(m.kickoff), new Date());
        return (
          <Card key={m.id} style={{ marginBottom: space.md }}>
            <Text variant="caption">{formatLocal(m.kickoff)}{open ? '' : ' · fermé'}</Text>
            <Text variant="sectionTitle" style={{ marginVertical: 6 }}>{m.home} contre {m.away}</Text>
            {m.result && <Text color={p.gold}>Résultat : {m.result.home} à {m.result.away}</Text>}
            {m.myPrediction && <Text variant="bodySmall" color={p.text2}>Mon pronostic : {m.myPrediction.home} à {m.myPrediction.away}</Text>}
            {open && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginTop: space.sm }}>
                <Field label={m.home} keyboardType="number-pad" value={draft[m.id]?.home ?? ''} onChangeText={(t) => setDraft((d) => ({ ...d, [m.id]: { home: t.replace(/\D/g, ''), away: d[m.id]?.away ?? '' } }))} style={{ flex: 1, marginBottom: 0 }} />
                <Field label={m.away} keyboardType="number-pad" value={draft[m.id]?.away ?? ''} onChangeText={(t) => setDraft((d) => ({ ...d, [m.id]: { away: t.replace(/\D/g, ''), home: d[m.id]?.home ?? '' } }))} style={{ flex: 1, marginBottom: 0 }} />
                <Button title="Valider" small onPress={() => save(m.id)} />
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

export function LeaderboardScreen({ navigation }: AppScreen<'Leaderboard'>) {
  const { p } = useTheme();
  const [scope, setScope] = useState<'city' | 'national'>('city');
  const q = useQuery({ queryKey: ['leaderboard', scope], queryFn: () => api.leaderboard(scope) });
  return (
    <Screen>
      <Header title="Classement du mois" onBack={navigation.goBack} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
        <Pill label="Ma ville" active={scope === 'city'} onPress={() => setScope('city')} />
        <Pill label="National" active={scope === 'national'} onPress={() => setScope('national')} />
      </View>
      {q.data?.map((r) => (
        <View key={`${r.rank}-${r.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: radius.field, backgroundColor: r.isMe ? p.gold + '22' : 'transparent' }}>
          <Text style={{ width: 28, fontFamily: fonts.bodyBold }} color={r.rank <= 3 ? p.gold : p.text3}>{r.rank}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodyMedium }}>{r.name}{r.isMe ? ' (moi)' : ''}</Text>
            <Text variant="caption">{r.city}</Text>
          </View>
          <Text style={{ fontFamily: fonts.bodySemi }}>{r.points}</Text>
        </View>
      ))}
      <Text variant="caption" style={{ marginTop: space.lg }}>Vous pouvez masquer votre nom dans Paramètres : vous apparaîtrez comme « Membre de votre ville », sans perdre vos points.</Text>
    </Screen>
  );
}
