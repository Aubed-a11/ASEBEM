/**
 * Écrans d'authentification (§7) : connexion par matricule, double authentification,
 * activation d'un membre existant, inscription d'un nouveau membre, mot de passe oublié.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, View, KeyboardAvoidingView, Platform } from 'react-native';
import { api } from '../api';
import { checkPassword, isValidCode, normalizeMatricule } from '../domain/auth';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, space } from '../theme/tokens';
import { useLayout } from '../theme/layout';
import { Banner, Button, Field, Header, Icon, Pill, Screen, Text } from '../components/ui';
import { showError } from '../lib/hooks';
import type { AuthScreen } from '../navigation/types';
import type { Section } from '../domain/types';

/** Champ matricule : préfixe ASEBEM- affiché, casse et espaces ignorés. */
function MatriculeField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  return (
    <Field
      label="Matricule ASEBEM"
      prefix="ASEBEM-"
      placeholder="2026-0142"
      value={value}
      onChangeText={(t) => onChange(t.toUpperCase().replace(/^ASEBEM-?/, '').replace(/[^0-9-]/g, '').slice(0, 9))}
      autoCapitalize="characters"
      autoCorrect={false}
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'visible-password'}
      textContentType="username"
      autoComplete="username"
      error={error}
      hint="Imprimé sur votre carte membre."
    />
  );
}

function PasswordField({ value, onChange, label = 'Mot de passe', isNew, error }: { value: string; onChange: (v: string) => void; label?: string; isNew?: boolean; error?: string | null }) {
  const [visible, setVisible] = useState(false);
  const { p } = useTheme();
  return (
    <View>
      <Field
        label={label}
        value={value}
        onChangeText={onChange}
        secureTextEntry={!visible}
        textContentType={isNew ? 'newPassword' : 'password'}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        autoCapitalize="none"
        error={error}
        hint={isNew ? '10 caractères minimum. Évitez les mots de passe courants.' : undefined}
      />
      <Pressable onPress={() => setVisible((v) => !v)} accessibilityRole="button" accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        style={{ position: 'absolute', right: 8, top: 26, width: 44, height: 52, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={visible ? 'eye-off' : 'eye'} size={18} color={p.text3} />
      </Pressable>
    </View>
  );
}

// --- Connexion (maquette écran 1) -------------------------------------------------

export function LoginScreen({ navigation }: AuthScreen<'Login'>) {
  const { p } = useTheme();
  const { wide } = useLayout();
  const signIn = useSession((s) => s.signIn);
  const locked = useSession((s) => s.locked);
  const unlock = useSession((s) => s.unlockWithBiometrics);
  const [matricule, setMatricule] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (locked) void unlock();
  }, [locked]);

  const submit = async () => {
    setError(null);
    const m = normalizeMatricule(matricule);
    if (!m) return setError('Format attendu : ASEBEM-AAAA-NNNN.');
    if (!password) return setError('Saisissez votre mot de passe.');
    setLoading(true);
    try {
      const r = await api.login(m, password);
      if (r.kind === 'two_factor') navigation.navigate('TwoFactor', { challengeId: r.challengeId, maskedEmail: r.maskedEmail });
      else await signIn(r.tokens);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connexion impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        {wide ? (
          <View style={{ marginTop: 40, marginBottom: 28 }}>
            <Text variant="screenTitle">Connexion</Text>
            <Text variant="body" color={p.text2} style={{ marginTop: 6 }}>Avec le matricule imprimé sur votre carte membre.</Text>
          </View>
        ) : (
          <View style={{ marginTop: 32, marginBottom: 32 }}>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }}>
              {[p.green, p.yellow, p.red].map((c) => <View key={c} style={{ width: 28, height: 6, borderRadius: 3, backgroundColor: c }} />)}
            </View>
            <Text variant="hero">ASEBEM</Text>
            <Text variant="body" color={p.text2} style={{ marginTop: 8 }}>
              Stagiaires et étudiants béninois au Maroc. Connectez-vous avec votre matricule.
            </Text>
          </View>
        )}

        {locked && (
          <Button title="Déverrouiller avec la biométrie" icon="unlock" variant="secondary" onPress={() => void unlock()} style={{ marginBottom: space.xl }} />
        )}

        {error && <Banner tone="danger" title={error} />}
        <MatriculeField value={matricule} onChange={setMatricule} />
        <PasswordField value={password} onChange={setPassword} />
        <Button title="Se connecter" onPress={submit} loading={loading} />

        <Pressable onPress={() => navigation.navigate('ForgotPassword', { matricule })} accessibilityRole="link" style={{ alignSelf: 'center', padding: 14 }}>
          <Text variant="bodySmall" color={p.gold} style={{ fontFamily: fonts.bodySemi }}>Mot de passe oublié ?</Text>
        </Pressable>

        <View style={{ height: 1, backgroundColor: p.line, marginVertical: space.xl }} />
        <Text variant="bodySmall" color={p.text2} style={{ marginBottom: space.md }}>Déjà membre mais jamais connecté à l’application ?</Text>
        <Button title="Activer mon compte" variant="secondary" icon="key" onPress={() => navigation.navigate('Activate', { matricule })} />
        <Button title="Devenir membre" variant="ghost" onPress={() => navigation.navigate('Register')} style={{ marginTop: space.sm }} />
        <Button title="Urgence" variant="ghost" icon="phone-call" onPress={() => navigation.navigate('Emergency')} style={{ marginTop: space.sm }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

// --- Double authentification (comptes du Bureau) -------------------------------------

export function TwoFactorScreen({ route, navigation }: AuthScreen<'TwoFactor'>) {
  const signIn = useSession((s) => s.signIn);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    if (!isValidCode(code)) return showError(new Error('Le code contient 6 chiffres.'));
    setLoading(true);
    try {
      await signIn(await api.verifyTwoFactor(route.params.challengeId, code));
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Double authentification" onBack={navigation.goBack} />
      <Text color={useTheme().p.text2} style={{ marginBottom: space.xl }}>
        Votre compte a des droits de gestion. Saisissez le code envoyé à {route.params.maskedEmail} (valable 10 minutes).
      </Text>
      <CodeField value={code} onChange={setCode} />
      <Button title="Valider" onPress={submit} loading={loading} />
    </Screen>
  );
}

function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field
      label="Code à 6 chiffres"
      value={value}
      onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      maxLength={6}
      style={{ marginBottom: space.lg }}
    />
  );
}

// --- Activation d'un membre existant ------------------------------------------------

export function ActivateScreen({ route, navigation }: AuthScreen<'Activate'>) {
  const signIn = useSession((s) => s.signIn);
  const [step, setStep] = useState<'matricule' | 'code'>('matricule');
  const [matricule, setMatricule] = useState(route.params?.matricule ?? '');
  const [masked, setMasked] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { p } = useTheme();
  const pwdCheck = checkPassword(password, { matricule: normalizeMatricule(matricule) });

  const request = async () => {
    const m = normalizeMatricule(matricule);
    if (!m) return showError(new Error('Format attendu : ASEBEM-AAAA-NNNN.'));
    setLoading(true);
    try {
      setMasked((await api.activateRequest(m)).maskedEmail);
      setStep('code');
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  const confirm = async () => {
    if (!isValidCode(code)) return showError(new Error('Le code contient 6 chiffres.'));
    if (!pwdCheck.ok) return showError(new Error(pwdCheck.errors[0]));
    setLoading(true);
    try {
      await signIn(await api.activateConfirm(normalizeMatricule(matricule)!, code, password)); // la charte s'affiche ensuite
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Header title="Activer mon compte" onBack={navigation.goBack} />
      {step === 'matricule' ? (
        <>
          <Text color={p.text2} style={{ marginBottom: space.xl }}>
            Saisissez le matricule de votre carte. Nous envoyons un code à l’adresse e-mail enregistrée par le Bureau.
          </Text>
          <MatriculeField value={matricule} onChange={setMatricule} />
          <Button title="Recevoir le code" onPress={request} loading={loading} />
          <Banner tone="info" title="Vous n’avez plus accès à cet e-mail ?" body="Faites une demande au Bureau avec une pièce d’identité. Le changement est validé par un administrateur." />
        </>
      ) : (
        <>
          <Text color={p.text2} style={{ marginBottom: space.xl }}>Code envoyé à {masked}. Il est valable 10 minutes.</Text>
          <CodeField value={code} onChange={setCode} />
          <PasswordField value={password} onChange={setPassword} label="Choisissez un mot de passe" isNew error={password && !pwdCheck.ok ? pwdCheck.errors[0] : null} />
          <Button title="Activer" onPress={confirm} loading={loading} />
          <Button title="Renvoyer le code" variant="ghost" onPress={request} style={{ marginTop: space.sm }} />
        </>
      )}
    </Screen>
  );
}

// --- Inscription d'un nouveau membre ----------------------------------------------------

export function RegisterScreen({ navigation }: AuthScreen<'Register'>) {
  const signIn = useSession((s) => s.signIn);
  const { p } = useTheme();
  const [sections, setSections] = useState<Section[]>([]);
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', sectionId: '', school: '', field: '', arrivalDate: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reg, setReg] = useState<{ id: string; masked: string } | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const pwdCheck = checkPassword(password, { email: form.email });

  useEffect(() => {
    api.listSections().then(setSections).catch(() => undefined);
  }, []);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.firstName.trim()) e.firstName = 'Obligatoire.';
    if (!form.lastName.trim()) e.lastName = 'Obligatoire.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'E-mail invalide.';
    if (form.phone.replace(/\D/g, '').length < 9) e.phone = 'Numéro invalide.';
    if (!form.sectionId) e.sectionId = 'Choisissez votre ville.';
    if (!form.school.trim()) e.school = 'Obligatoire.';
    if (!form.field.trim()) e.field = 'Obligatoire.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.arrivalDate)) e.arrivalDate = 'Format AAAA-MM-JJ.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const r = await api.register({ ...form, email: form.email.trim().toLowerCase() });
      setReg({ id: r.registrationId, masked: r.maskedEmail });
      setStep('code');
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  const confirm = async () => {
    if (!reg) return;
    if (!isValidCode(code)) return showError(new Error('Le code contient 6 chiffres.'));
    if (!pwdCheck.ok) return showError(new Error(pwdCheck.errors[0]));
    setLoading(true);
    try {
      // Étapes suivantes dans l'app : charte, puis paiement 200 + 100 DH → matricule
      await signIn(await api.registerConfirm(reg.id, code, password));
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header title="Devenir membre" onBack={navigation.goBack} />
        <StepDots step={step === 'form' ? 1 : 2} total={4} />
        {step === 'form' ? (
          <>
            <Text color={p.text2} style={{ marginBottom: space.xl }}>
              Droit d’adhésion 200 DH (une seule fois) + cotisation annuelle 100 DH. Votre matricule est attribué après le paiement.
            </Text>
            <Field label="Prénom" value={form.firstName} onChangeText={set('firstName')} error={errors.firstName} textContentType="givenName" />
            <Field label="Nom" value={form.lastName} onChangeText={set('lastName')} error={errors.lastName} textContentType="familyName" />
            <Field label="E-mail" value={form.email} onChangeText={set('email')} error={errors.email} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
            <Field label="Téléphone" value={form.phone} onChangeText={set('phone')} error={errors.phone} keyboardType="phone-pad" textContentType="telephoneNumber" hint="Visible de personne par défaut." />
            <Text variant="label" style={{ marginBottom: 6 }}>Ville de résidence</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: errors.sectionId ? 4 : space.lg }}>
              {sections.map((s) => <Pill key={s.id} label={s.name} active={form.sectionId === s.id} onPress={() => set('sectionId')(s.id)} />)}
            </View>
            {errors.sectionId && <Text variant="caption" color={p.red} style={{ marginBottom: space.lg }}>{errors.sectionId}</Text>}
            <Field label="Établissement" value={form.school} onChangeText={set('school')} error={errors.school} />
            <Field label="Filière" value={form.field} onChangeText={set('field')} error={errors.field} />
            <Field label="Date d’arrivée au Maroc" value={form.arrivalDate} onChangeText={set('arrivalDate')} error={errors.arrivalDate} placeholder="2026-09-15" keyboardType="numbers-and-punctuation" />
            <Text variant="caption" style={{ marginBottom: space.lg }}>
              En continuant, vous acceptez la politique de confidentialité et les conditions d’utilisation. Aucune pièce d’identité n’est demandée.
            </Text>
            <Button title="Continuer" onPress={submit} loading={loading} />
          </>
        ) : (
          <>
            <Text color={p.text2} style={{ marginBottom: space.xl }}>Code envoyé à {reg?.masked}. Choisissez ensuite votre mot de passe.</Text>
            <CodeField value={code} onChange={setCode} />
            <PasswordField value={password} onChange={setPassword} isNew error={password && !pwdCheck.ok ? pwdCheck.errors[0] : null} />
            <Button title="Créer mon compte" onPress={confirm} loading={loading} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function StepDots({ step, total }: { step: number; total: number }) {
  const { p } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginBottom: space.lg }} accessibilityLabel={`Étape ${step} sur ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? p.gold : p.surface2 }} />
      ))}
    </View>
  );
}

// --- Mot de passe oublié ---------------------------------------------------------------

export function ForgotPasswordScreen({ route, navigation }: AuthScreen<'ForgotPassword'>) {
  const [step, setStep] = useState<'matricule' | 'code' | 'done'>('matricule');
  const [matricule, setMatricule] = useState(route.params?.matricule ?? '');
  const [masked, setMasked] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { p } = useTheme();
  const pwdCheck = checkPassword(password, { matricule: normalizeMatricule(matricule) });

  const request = async () => {
    const m = normalizeMatricule(matricule);
    if (!m) return showError(new Error('Format attendu : ASEBEM-AAAA-NNNN.'));
    setLoading(true);
    try {
      setMasked((await api.passwordResetRequest(m)).maskedEmail);
      setStep('code');
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  const confirm = async () => {
    if (!pwdCheck.ok) return showError(new Error(pwdCheck.errors[0]));
    setLoading(true);
    try {
      await api.passwordResetConfirm(normalizeMatricule(matricule)!, code, password);
      setStep('done');
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Mot de passe oublié" onBack={navigation.goBack} />
      {step === 'matricule' && (
        <>
          <MatriculeField value={matricule} onChange={setMatricule} />
          <Button title="Recevoir un code" onPress={request} loading={loading} />
        </>
      )}
      {step === 'code' && (
        <>
          <Text color={p.text2} style={{ marginBottom: space.xl }}>Si ce matricule existe, un code a été envoyé à {masked}.</Text>
          <CodeField value={code} onChange={setCode} />
          <PasswordField value={password} onChange={setPassword} label="Nouveau mot de passe" isNew error={password && !pwdCheck.ok ? pwdCheck.errors[0] : null} />
          <Button title="Changer le mot de passe" onPress={confirm} loading={loading} />
        </>
      )}
      {step === 'done' && (
        <>
          <Banner tone="success" title="Mot de passe changé" body="Toutes vos sessions ont été déconnectées. Connectez-vous avec le nouveau mot de passe." />
          <Button title="Retour à la connexion" onPress={() => navigation.navigate('Login')} />
        </>
      )}
    </Screen>
  );
}
