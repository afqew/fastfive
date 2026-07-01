export function AuthRequiredPanel({ mode, status, onModeChange, onSubmit, onPasswordReset, onBack }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">로그인이 필요한 메뉴야</h2>
          <p className="mt-1 text-sm text-gray-500">
            공고 탐색은 로그인 없이 볼 수 있고, 저장/숨김/지원관리/이력서는 계정에 안전하게 보관할게.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="self-start rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50"
        >
          전체 공고로
        </button>
      </div>
      <AuthScreen
        mode={mode}
        status={status}
        onModeChange={onModeChange}
        onSubmit={onSubmit}
        onPasswordReset={onPasswordReset}
        compact
      />
    </section>
  );
}

export function AuthScreen({ mode, status, onModeChange, onSubmit, onPasswordReset, compact = false, onCancel }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const isSignup = mode === 'signup';

  const form = (
    <form
      onSubmit={event => {
        event.preventDefault();
        onSubmit?.({ email, password, mode });
      }}
      className={`w-full max-w-sm rounded-xl border border-gray-200 bg-white p-5 shadow-sm ${compact ? 'mx-auto' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-gray-900">구직 공고 모아보기</h1>
          <p className="mt-1 text-sm text-gray-500">
            {compact ? '개인 기능을 쓰려면 로그인해줘.' : '이력서와 지원 기록을 보호하려고 로그인 후 사용할 수 있게 바꿨어.'}
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-400 hover:bg-gray-50 hover:text-gray-700"
          >
            닫기
          </button>
        )}
      </div>

      <label className="mt-5 block text-xs font-medium text-gray-500">
        이메일
        <input
          type="email"
          value={email}
          onChange={event => setEmail(event.target.value)}
          required
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />
      </label>

      <label className="mt-3 block text-xs font-medium text-gray-500">
        비밀번호
        <input
          type="password"
          value={password}
          onChange={event => setPassword(event.target.value)}
          required
          minLength={6}
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />
      </label>

      {status && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{status}</p>
      )}

      <button
        type="submit"
        className="mt-4 w-full rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        {isSignup ? '회원가입' : '로그인'}
      </button>

      <div className="mt-3 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => onModeChange?.(isSignup ? 'signin' : 'signup')}
          className="text-gray-500 hover:text-gray-900"
        >
          {isSignup ? '이미 계정이 있어요' : '새 계정 만들기'}
        </button>
        <button
          type="button"
          onClick={() => onPasswordReset?.(email)}
          className="text-gray-400 hover:text-gray-700"
        >
          비밀번호 재설정
        </button>
      </div>
    </form>
  );

  if (compact) return form;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      {form}
    </div>
  );
}
