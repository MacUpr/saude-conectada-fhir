import type { ReactNode } from 'react';

/** Componentes de base compartilhados — mesma convenção dos outros protótipos. */

export function Cartao({
  titulo,
  descricao,
  acoes,
  children,
  destaque,
}: {
  titulo?: ReactNode;
  descricao?: ReactNode;
  acoes?: ReactNode;
  children?: ReactNode;
  destaque?: 'ok' | 'alerta' | 'critico' | 'neutro';
}) {
  const borda = {
    ok: 'border-l-4 border-l-ok-500',
    alerta: 'border-l-4 border-l-alerta-500',
    critico: 'border-l-4 border-l-critico-500',
    neutro: '',
  }[destaque ?? 'neutro'];

  return (
    <section className={`rounded-lg border border-tinta-200 bg-white p-5 shadow-sm ${borda}`}>
      {(titulo || acoes) && (
        <header className="mb-3 flex items-start justify-between gap-4">
          <div>
            {titulo && <h2 className="text-lg font-semibold text-tinta-800">{titulo}</h2>}
            {descricao && <p className="mt-0.5 text-sm text-tinta-600">{descricao}</p>}
          </div>
          {acoes && <div className="flex shrink-0 gap-2">{acoes}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Etiqueta({
  children,
  tom = 'neutro',
}: {
  children: ReactNode;
  tom?: 'ok' | 'alerta' | 'critico' | 'agua' | 'eletrico' | 'neutro';
}) {
  const tons = {
    ok: 'bg-ok-100 text-ok-700',
    alerta: 'bg-alerta-100 text-alerta-700',
    critico: 'bg-critico-100 text-critico-700',
    agua: 'bg-agua-100 text-agua-700',
    eletrico: 'bg-eletrico-100 text-eletrico-700',
    neutro: 'bg-tinta-200/60 text-tinta-600',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tons[tom]}`}>
      {children}
    </span>
  );
}

export function Botao({
  children,
  onClick,
  variante = 'primario',
  type = 'button',
  disabled,
  carregando = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  variante?: 'primario' | 'secundario' | 'perigo';
  type?: 'button' | 'submit';
  disabled?: boolean;
  carregando?: boolean;
}) {
  const variantes = {
    primario: 'bg-eletrico-500 text-white hover:bg-eletrico-700',
    secundario: 'border border-tinta-200 bg-white text-tinta-600 hover:bg-tinta-50',
    perigo: 'bg-critico-500 text-white hover:bg-critico-700',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || carregando}
      className={`rounded-md px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variantes[variante]}`}
    >
      {carregando ? 'Aguarde…' : children}
    </button>
  );
}

export function Entrada({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  step,
  required = false,
}: {
  label: string;
  value: string | number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  type?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-tinta-700 mb-1">
        {label}
      </label>
      <input
        type={type}
        step={step}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-md border border-tinta-300 bg-white p-2 text-sm text-tinta-800 focus:border-eletrico-500 focus:outline-none"
      />
    </div>
  );
}

export function Carregando({ que = 'dados' }: { que?: string }) {
  return (
    <p role="status" className="py-8 text-center text-sm text-tinta-400">
      Carregando {que}…
    </p>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-tinta-200 py-8 text-center text-sm text-tinta-400">
      {children}
    </p>
  );
}

export function Erro({ erro }: { erro: unknown }) {
  const mensagem = erro instanceof Error ? erro.message : 'Erro inesperado';
  const motivo = (erro as { motivo?: string })?.motivo;
  return (
    <div role="alert" className="rounded-md border border-critico-500/30 bg-critico-100 p-4 text-sm text-critico-700">
      <strong className="font-semibold">{mensagem}</strong>
      {motivo && <p className="mt-1 opacity-80">{motivo}</p>}
    </div>
  );
}

/** Rótulos em português para as categorias LGPD. */
export const NOME_CATEGORIA: Record<string, string> = {
  GENERAL_HEALTH: 'Histórico geral',
  LAB_RESULTS_STANDARD: 'Exames laboratoriais',
  OCCUPATIONAL_ASO: 'ASO / aptidão ocupacional',
  IMAGING: 'Imagens médicas',
  RESTRICTED_SENSITIVE: 'Dados sensíveis (saúde mental, ISTs, genômica)',
  PRESCRIPTION: 'Prescrições',
  VACCINATION: 'Vacinas',
};

export const NOME_FINALIDADE: Record<string, string> = {
  TREAT: 'Tratamento clínico',
  EMERGENCY: 'Emergência',
  ETR: 'Exame admissional/periódico',
  PAY: 'Faturamento e convênio',
  RESEARCH: 'Pesquisa científica',
};

export function formatarData(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
