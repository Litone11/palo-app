/**
 * O corpo de uma nota é markdown simples, uma linha de cada vez: títulos,
 * listas, listas numeradas, citações e caixas de visto. O editor mostra cada
 * linha já formatada e esconde a sintaxe; o texto guardado continua a ser
 * markdown que se lê em qualquer lado.
 *
 * Uma caixa de visto que virou tarefa leva no fim um comentário HTML com o id
 * da tarefa (`<!--t:id-->`), invisível em qualquer leitor de markdown.
 */
export type BlockKind = 'p' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'check' | 'quote';

export type Block = {
  kind: BlockKind;
  text: string;
  /** Só nas caixas de visto. */
  checked: boolean;
  /** O número escrito, nas listas numeradas. */
  n: number;
  /** A tarefa a que a caixa de visto está ligada. */
  taskId: string | null;
};

const TASK_MARK = /\s*<!--t:([\w-]+)-->\s*$/;

const block = (kind: BlockKind, text: string, extra: Partial<Block> = {}): Block => ({ kind, text, checked: false, n: 0, taskId: null, ...extra });

export function parseLine(line: string): Block {
  let m: RegExpMatchArray | null;
  if ((m = line.match(/^(#{1,3}) (.*)$/))) return block(`h${m[1].length}` as BlockKind, m[2]);
  // "- [ ] ", "* [x] " e o atalho "[] ".
  if ((m = line.match(/^[-*] \[([ xX])\] (.*)$/)) || (m = line.match(/^\[([ xX]?)\] (.*)$/))) {
    const mark = m[2].match(TASK_MARK);
    return block('check', mark ? m[2].slice(0, mark.index) : m[2], { checked: m[1].toLowerCase() === 'x', taskId: mark?.[1] ?? null });
  }
  if ((m = line.match(/^[-*•] (.*)$/))) return block('bullet', m[1]);
  if ((m = line.match(/^(\d{1,3})[.)] (.*)$/))) return block('number', m[2], { n: Number(m[1]) });
  if ((m = line.match(/^> (.*)$/))) return block('quote', m[1]);
  return block('p', line);
}

export function serialize(b: Block): string {
  switch (b.kind) {
    case 'h1':
      return `# ${b.text}`;
    case 'h2':
      return `## ${b.text}`;
    case 'h3':
      return `### ${b.text}`;
    case 'bullet':
      return `- ${b.text}`;
    case 'number':
      return `${b.n || 1}. ${b.text}`;
    case 'quote':
      return `> ${b.text}`;
    case 'check':
      return `- [${b.checked ? 'x' : ' '}] ${b.text}${b.taskId ? ` <!--t:${b.taskId}-->` : ''}`;
    default:
      return b.text;
  }
}

export const isList = (b: Block) => b.kind === 'bullet' || b.kind === 'number' || b.kind === 'check';

/** A linha seguinte quando se carrega em Enter: as listas continuam, o resto volta a ser parágrafo. */
export function continuation(b: Block, text: string): Block {
  if (b.kind === 'bullet') return block('bullet', text);
  if (b.kind === 'number') return block('number', text, { n: (b.n || 1) + 1 });
  if (b.kind === 'check') return block('check', text);
  if (b.kind === 'quote') return block('quote', text);
  return block('p', text);
}

/** O texto de uma linha sem a sintaxe, para pré-visualizações e pesquisa. */
export const plainLine = (line: string) => parseLine(line.trim()).text.trim();

/** Os ids das tarefas que vivem dentro do corpo de uma nota. */
export const linkedTaskIds = (body: string) =>
  body
    .split('\n')
    .map(parseLine)
    .filter((b) => b.kind === 'check' && b.taskId)
    .map((b) => b.taskId as string);
