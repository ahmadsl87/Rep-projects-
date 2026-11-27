import { Dialog } from '../components/Dialog';
import { ALT, MOD } from '../lib/shortcuts';

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Anywhere',
    keys: [
      [`${ALT} 1 … ${ALT} 0`, 'Go to a sidebar section'],
      [`${ALT} N`, 'New journal entry'],
      ['?', 'Show this list'],
    ],
  },
  {
    title: 'Journal entry',
    keys: [
      [`${MOD} Enter`, 'Post the entry'],
      [`${MOD} S`, 'Save as draft'],
      [`${ALT} L`, 'Add a line'],
      ['Enter (in the last amount)', 'Add a line and jump to it'],
      ['↑ ↓ then Enter / Tab', 'Choose an account in the picker'],
      ['Typing a debit', 'Clears the credit on that line (and vice versa)'],
    ],
  },
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title="Keyboard shortcuts" onClose={onClose}>
      {GROUPS.map((g) => (
        <section key={g.title} className="stack" style={{ gap: 6 }}>
          <h3>{g.title}</h3>
          <table className="grid">
            <tbody>
              {g.keys.map(([k, what]) => (
                <tr key={k}>
                  <td style={{ width: 220 }}><kbd className="key">{k}</kbd></td>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </Dialog>
  );
}
