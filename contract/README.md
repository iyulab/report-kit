# Contract cases

`cases.json` says what every implementation of the document contract does. The tests of each language read this same file.

| `does` | Input | Expected |
|---|---|---|
| `read` | the text of a report | the fields named in `expect`; `null` means absent |
| `write` | the fields of a report | the text |
| `clean` | what a model wrote | the body |
| `check` | a body | the codes of the problems, in order |
| `demote` | a body | the body |

`check` and `demote` run with one drawn fence, `figure`: JSON, an object, with a text `kind`. The shortest body is 1 character unless
`minLength` is given.
