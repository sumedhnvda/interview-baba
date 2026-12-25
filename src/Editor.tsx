import { useEffect, useRef } from 'react'
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { basicSetup } from 'codemirror'
import { EditorView, keymap } from '@codemirror/view'
import { javascript } from '@codemirror/lang-javascript'
import { indentWithTab } from '@codemirror/commands'
import type { Language } from './interview'
export function Editor({
  value,
  lang,
  change,
  run,
}: {
  value: string
  lang: Language
  change: (s: string) => void
  run: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const ref = useRef({ change, run })
  ref.current = { change, run }
  useEffect(() => {
    const v = new EditorView({
      doc: value,
      parent: host.current!,
      extensions: [
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              ref.current.run()
              return true
            },
          },
          indentWithTab,
        ]),
        basicSetup,
        javascript({ typescript: lang === 'TypeScript' }),
        syntaxHighlighting(
          HighlightStyle.define([
            { tag: tags.keyword, color: '#8742d3' },
            { tag: tags.variableName, color: '#25416e' },
            { tag: tags.function(tags.variableName), color: '#215bc8' },
            { tag: tags.comment, color: '#77839b', fontStyle: 'italic' },
            { tag: tags.string, color: '#17865b' },
            { tag: tags.number, color: '#b45321' },
            { tag: tags.typeName, color: '#11776c' },
          ]),
        ),
        EditorView.contentAttributes.of({ 'aria-label': 'Solution editor' }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) ref.current.change(u.state.doc.toString())
        }),
      ],
    })
    return () => v.destroy()
  }, [])
  return <div ref={host} className="editor" />
}
