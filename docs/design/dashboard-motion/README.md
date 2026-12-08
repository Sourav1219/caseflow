# CaseFlow dashboard motion demos

Open [the local preview](http://127.0.0.1:4174/). Pick Admin, Doctor, or Reception and switch between the original dashboard and the motion ideas. The demo bundles the project’s existing dashboard components and stylesheet with fictional data. Dashboard links show their application destination in a preview dialog.

| Demo | Try it |
| --- | --- |
| [Original](http://127.0.0.1:4174/?role=admin&mode=original) | Compare the same dashboard with its existing interactions. |
| [Scroll reveal](http://127.0.0.1:4174/?role=admin&mode=scroll) | Scroll past the greeting. Today’s figures appear in a compact bar, cards reveal as they enter view, and the bar offers shortcuts to Activity and Analytics. |
| [Flipping cards](http://127.0.0.1:4174/?role=admin&mode=flip) | Choose **Flip for details** below Staff. Flip it back to return to the summary. |
| [Chart focus](http://127.0.0.1:4174/?role=admin&mode=focus) | Open the expand control next to **Visits by day**, use the arrow keys on the dial, and press Escape to return. This mode is offered on the Admin and Doctor dashboards. |

To serve the saved build, run from the CaseFlow root.

```sh
python3 -m http.server 4174 --bind 127.0.0.1 --directory docs/design/dashboard-motion
```

The build can be regenerated from the existing frontend using `build.mjs` with an available esbuild installation. Set `CASEFLOW_DEMO_ESBUILD` to its module path when installed outside the repository. The script uses the development stylesheet and fonts already served by the local CaseFlow app.
