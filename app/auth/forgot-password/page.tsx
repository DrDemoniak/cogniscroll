import ThemeMotif from '@/components/ui/ThemeMotif';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

/**
 * Page « Mot de passe oublié »
 */
export default function ForgotPasswordPage() {
  return (
    <div className="auth-page">
      <div className="auth-left" style={{ background: 'var(--theme-philosophie)' }}>
        <ThemeMotif themeId="philosophie" />
        <h1 className="text-4xl font-bold mb-4">Pas de panique !</h1>
        <p className="text-lg">On t&apos;aide à retrouver ton compte et ta progression.</p>
      </div>
      <div className="auth-right">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
