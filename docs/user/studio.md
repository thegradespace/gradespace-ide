# Studio

Studio is where you compare design options side by side and choose one. When an agent
designs something, such as a slide, a page, a logo or a social graphic, it saves two
or three options as a set, and Studio shows them.

## Open Studio

Present and Studio chats open it for you. In any other chat, use the panel's **+** menu
and choose **Studio**. On mobile, use the Studio button in a Present or Studio chat's
header.

Studio lists every option set in the project, newest first. Use **Search sets** to
find an older one.

## Choose an option

- **Pick** marks the option you want. The agent reads your pick in its next turn, so
  you can just say "build it". Click again to clear it.
- **Comment on a spot** pins a comment to one place in an option. Comments are added
  to your next message for the agent. Pins work at desktop width only.
- **Compare side by side** puts two options next to each other. **Mix options**
  keeps the parts you like from several options and asks the agent for a mixed one.
- **Full screen** and **Open in new window** show an option at full size. Use the
  page width and zoom controls to check how it looks on a phone.
- **Download** and **Export file** save an option to your computer.

## Share a design

**Share this design** creates a link anyone can open without Gradespace IDE. Choose
how long the link lasts and whether viewers can comment. **Refresh client comments**
brings their comments into Studio.

Sharing needs a share key: add it in **Settings → Maintenance → Share links**.
The same section lists your links, so you can turn one off.

## Where options are saved

Each set is a folder in the project at `.gradespace/studio/<date-name>/`, holding the
options and a `studio.json` file that names them. The Gradespace skills add
`.gradespace/` to the repository's local exclude list, so sets are not committed.
