# Project rules

## Mandatory documentation rule

Whenever you complete a task, implement a new feature, make a significant code
change, or add a new section to the project, follow this protocol before
finishing the response:

1. **Create a dedicated feature `.md` file**
   - Name it after the feature or change (e.g. `docs/feature-name.md`). If the
     feature already has a file, update that file.
   - Write the technical details, implementation steps and purpose of the change.
   - Save it in the workspace. If a server path is accessible within the
     workspace environment, save a duplicate there too.
2. **Update the brief index (`index.md`)**
   - Add a bullet linking to the file, with a 1–2 sentence summary.
3. **Update the detailed index (`detailed_index.md`)**
   - Add a comprehensive entry: what the file covers, how the feature works, its
     purpose, and how it interacts with the rest of the system.
4. **Trigger**
   - Do this automatically at the end of every prompt where a change is made.
   - Update `index.md` and `detailed_index.md` together whenever any `.md` file
     is added or modified. Do not wait to be reminded.
