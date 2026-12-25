import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

/**
 * Page « Mot de passe oublié »
 */
export default function ForgotPasswordPage() {
  return (
    <div className="auth-page flex h-screen container items-center justify-center">
      <div className="auth-left hidden md:flex flex-col justify-center flex-1 p-8">
        <h1 className="text-4xl font-bold mb-4">Pas de panique !</h1>
        <p className="text-lg">On t&apos;aide à retrouver ton compte et ta progression.</p>
      </div>
      <div className="auth-right flex-1 p-8 card card-glass max-w-md w-full">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
