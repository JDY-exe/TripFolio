# TripFolio common design system

The public design-system API is exported from
`frontend/src/components/common/index.ts`. Import from that barrel rather than
from component implementation paths. `ScreenLoadingOverlay` is the one internal
shell component and is documented separately below.

```tsx
import { Button, Text, displayAlert } from '../../components/common';
```

All components accept `className` where appropriate. Prefer their semantic
props first and use `className` for layout or exceptional presentation. Colors
come from the semantic theme tokens in `frontend/src/index.css`, and animated
components respect reduced-motion preferences.

## 1. Button

The standard control for visible text actions. It renders a native `<button>`,
defaults to `type="button"`, and forwards native button attributes.

```tsx
<Button variant="secondary" size="lg" leadingIcon={<Camera />}>
  Add picture
</Button>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `variant` | `primary \| secondary \| outline \| ghost \| dangerGhost \| danger` | `primary` | Selects the semantic color treatment. |
| `size` | `sm \| md \| lg` | `md` | Controls minimum height, padding, and spacing. |
| `fullWidth` | `boolean` | `false` | Makes the button fill its container. |
| `leadingIcon` | `ReactNode` | — | Places an icon before the label. |
| `trailingIcon` | `ReactNode` | — | Places an icon after the label. |

Use `Button` when the action has visible text. Disabled buttons use native
`disabled` behavior and become non-interactive.

## 2. IconButton

A compact, circular button for icon-only actions. It shares Button's variants
and control sizes. The required `label` prop is rendered internally as hidden
button text, keeping feature code free of ARIA-label plumbing.

```tsx
<IconButton label="Delete trip" icon={<Trash />} variant="danger" />
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `label` | `string` | Required | Names the action through hidden text. |
| `icon` | `ReactNode` | Required | Supplies the visible icon. |
| `variant` | `primary \| secondary \| outline \| ghost \| dangerGhost \| danger` | `ghost` | Selects the semantic color treatment. |
| `size` | `sm \| md \| lg` | `md` | Produces a 36, 44, or 48 pixel square control. |

Use this only when the icon communicates the action visually. Use `Button`
when a visible label would make the interface clearer.

## 3. Text

The default typography primitive. It is polymorphic: `as` chooses semantic HTML
while `variant` controls appearance independently.

```tsx
<Text as="h2" variant="headline">Profile Info</Text>
<Text color="muted">email@example.com</Text>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `as` | `ElementType` | `p` | Selects the rendered element. |
| `variant` | `display \| headline \| title \| body \| label \| caption` | `body` | Selects the type scale. |
| `color` | `inherit \| default \| muted \| primary \| error \| on-primary` | `default` | Selects a semantic foreground color. |
| `children` | `ReactNode` | Required | Supplies the text or inline content. |

Use `Text` for routine headings, labels, descriptions, and body copy. Choose
semantic elements such as `h1`, `h2`, `label`, `dt`, and `dd` through `as`.
The `display` and `headline` variants use Instrument Serif for page-level
headings; `title` and smaller variants stay in the sans-serif family.

## 4. DropdownMenu

An icon-triggered action menu with keyboard navigation, outside dismissal, and
themed destructive actions.

```tsx
<DropdownMenu
  label="Trip actions"
  icon={<Ellipsis aria-hidden size={20} />}
  items={[{ label: 'Delete trip', tone: 'danger', onSelect: removeTrip }]}
/>
```

| Prop | Type | Purpose |
| --- | --- | --- |
| `label` | `string` | Accessible name for the trigger and menu. |
| `triggerLabel` | `string` | Optional visible label; renders a ghost Button with the icon and disclosure chevron. Omit for an icon-only trigger. |
| `icon` | `ReactNode` | Icon displayed inside the trigger. |
| `items` | `DropdownMenuItem[]` | Menu actions with optional icons and `default` or `danger` tone. |
| `className` | `string` | Optional classes on the menu wrapper. |

Use `triggerLabel` for creation menus such as “Add to day”. Existing action menus
retain their icon-only triggers. The trigger accepts `data-cy`; individual items
accept `dataCy` for stable automation hooks.

Menu items support arrow, Home, End, Escape, and Tab keys. Destructive actions
use the error color token and should retain their confirmation step where needed.

## 5. TextField

A labeled native text input with optional hint or validation copy. Inputs use a
filled surface without idle borders; focus and validation errors use rings. Native input
attributes such as `name`, `type`, `autoComplete`, `required`, and `disabled`
pass through; native `size` is intentionally omitted.

```tsx
<TextField
  id="email"
  name="email"
  type="email"
  label="Email"
  hint="Use the address connected to your account."
/>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `id` | `string` | Required | Connects the visible label and supporting copy. |
| `label` | `string` | Required | Supplies the visible field label. |
| `labelAction` | `ReactNode` | — | Places an optional help control beside the label. |
| `hint` | `string` | — | Shows supporting text below the input. |
| `error` | `string` | — | Shows error text and applies the invalid treatment. |
| `as` | `input \| select` | `input` | Renders a native select with option children. Native attributes and change events are typed for the chosen element. |

`hideLabel` visually hides the label while retaining its accessible name. Use it
for self-explanatory search fields with `leadingIcon`; visible labels remain the
default. `textSize="title"` emphasizes important values using the shared title scale.

When both `error` and `hint` are supplied, the error is displayed. Validation
and form state remain the responsibility of the consuming feature.

`TextArea` uses the same borderless filled input surface and focus/error rings as
`TextField`.

## 6. LoadingIndicator

An indeterminate M3 Expressive wait animation rendered on a canvas. It morphs
through seven shapes and becomes static when reduced motion is requested.

```tsx
<LoadingIndicator size={64} contained shapeDuration={3000} />
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `label` | `string` | `Loading` | Supplies fallback text for the canvas. |
| `size` | `number` | `48` | Sets square width and height in pixels. |
| `color` | `string` | Current text color | Sets the morphing shape color. |
| `contained` | `boolean` | `false` | Draws the circular container behind the shape. |
| `containerColor` | `string` | Translucent primary | Sets that container's color. |
| `shapeDuration` | `number` | Animator default | Sets milliseconds between morphs. |

Use this when work has an unknown duration. Use `useLoading()` for
screen-blocking work rather than creating a page-specific overlay.

## 7. CircularProgressIndicator

A determinate or indeterminate SVG progress ring. The active indicator uses the
M3 Expressive wave treatment while the remaining track stays circular.

```tsx
<CircularProgressIndicator value={3} max={5} label="Uploading photos" />
<CircularProgressIndicator indeterminate />
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `value` | `number` | `0` | Current determinate progress. |
| `max` | `number` | `100` | Value representing completion. |
| `indeterminate` | `boolean` | `false` | Uses an animated unknown-progress state. |
| `label` | `string` | `Progress` | Supplies the SVG title. |
| `size` | `number` | `52` | Sets square dimensions in pixels. |
| `thickness` | `number` | `4` | Sets track and indicator width. |
| `color` | `string` | Primary token | Sets active indicator color. |
| `trackColor` | `string` | Primary-container token | Sets remaining-track color. |
| `waveAmplitude` | `number` | `2` | Sets wave height; `0` creates a circle. |
| `wavelength` | `number` | `14` | Approximates spacing between wave crests. |
| `gap` | `number` | `6` | Separates active and remaining arcs. |
| `animationDuration` | `number` | `1600` | Sets the indeterminate cycle in milliseconds. |

Invalid sizes and ranges are normalized internally. Prefer this component over
`LoadingIndicator` when progress is measurable or progress semantics matter.

## 8. ScreenLoadingOverlay

The application-shell overlay for screen-blocking work. It reads `isLoading`
from `LoadingContext`, locks document scrolling, moves focus into the overlay,
and restores both focus and scrolling when work completes. It displays a large
`LoadingIndicator` over a blurred surface.

This component has no props and is mounted once by `App`. Feature code should
not render it directly; call `setLoading(true)` and restore
`setLoading(false)` in a `finally` block through `useLoading()`.

Unlike the other components in this document, it is an internal direct import:

```tsx
import ScreenLoadingOverlay from './components/common/LoadingIndicator/ScreenLoadingOverlay';
```

## 9. MediaUpload

A shared file-picker and drag-and-drop surface for images, video, audio, or
unrestricted files. It filters dropped files, supports single or multiple
selection, and uses the shared loading indicators.

```tsx
<MediaUpload
  mediaType="image"
  multiple
  name="photos"
  onFilesSelected={(names) => setSelectedNames(names)}
/>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `width` | CSS width | `100%` | Sets the complete surface width. Numbers mean pixels. |
| `height` | CSS height | `384` | Sets the complete surface height. Numbers mean pixels. |
| `multiple` | `boolean` | `false` | Allows more than one selected file. |
| `mediaType` | `image \| video \| audio \| any` or an array | `any` | Controls picker acceptance and dropped-file filtering. |
| `loading` | `boolean` | `false` | Replaces the picker with a loading state. |
| `loadingIndicatorType` | `expressive \| circular` | `expressive` | Selects the shared wait indicator. |
| `label` | `string` | Generated | Overrides the visible picker label. |
| `loadingLabel` | `string` | `Uploading media` | Describes the loading state. |
| `name` | `string` | `media` | Sets the hidden input's native form name. |
| `disabled` | `boolean` | `false` | Prevents picker and drop selection. |
| `buttonOnly` | `boolean` | `false` | Shows only the picker button when replacing an existing image. |
| `onFilesSelected` | `(names: readonly string[]) => void` | — | Reports accepted filenames. |

`MediaUpload` does not upload, preview, or retain file contents itself. It can
report filenames or selected `File` objects and clears the hidden input so the
same file can be selected again. Use `ImageUploadField` for the complete
single-image crop and preview workflow.

## 10. ImageUploadField

The shared single-image workflow for selection, interactive cropping, zoom,
compression, and preview. It composes `MediaUpload` and uses a destination
preset to keep output shape and size consistent.

```tsx
<ImageUploadField
  label="Add a cover image"
  name="trip-cover"
  onAccept={setCoverFile}
  preset={tripCoverImagePreset}
  previewAlt="Selected trip cover"
  value={coverFile}
/>
```

| Prop | Type | Purpose |
| --- | --- | --- |
| `preset` | `ImageUploadPreset` | Sets aspect ratio, guide shape, output dimensions, and compression limit. |
| `value` | `File` | Supplies the processed image owned by the consuming form. |
| `existingImageUrl` | `string` | Shows a previously saved image until a new crop is accepted. |
| `previewAlt` | `string` | Describes the accepted or existing preview. |
| `label` | `string` | Labels the initial picker action. |
| `replaceLabel` | `string` | Labels the picker after a preview exists. |
| `name` | `string` | Sets the hidden input's native form name. |
| `pickerHeight` | `number` | Sets the non-editing picker height. |
| `pickerButtonOnly` | `boolean` | Uses a compact picker button for the initial selection; cropping and previews are retained. |
| `disabled` | `boolean` | Prevents selection and crop confirmation. |
| `onAccept` | `(file: File) => void \| Promise<void>` | Receives the cropped JPEG for draft state or immediate persistence. |
| `onCancelEdit` | `() => void` | Optionally runs after canceling the crop, such as closing an image-only modal. |
| `onCropStatusChange` | `(status: ImageCropStatus) => void` | Reports whether cropping or processing is active so a larger form can disable its own actions. |
| `acceptLabel`, `cancelLabel`, `processingLabel` | `string` | Customize the crop action labels. |
| `showAcceptedPreview` | `boolean` | Displays an accepted crop; set to `false` when acceptance closes the editor. |

Use `profileImagePreset` for square avatars and `tripCoverImagePreset` for 16:9
trip covers. The field renders its own crop actions and uses the format caption
for validation errors. When an image is accepted, it shows a preview with only
a replacement button. Features retain responsibility for persistence because
profile images use data URLs while trip covers use multipart uploads.

## 11. Modal

A controlled modal rendered directly where it appears in the React tree. It
does not use a portal or shadow DOM. The fixed overlay uses `z-[100]`, the panel
has four equally rounded corners, and opening and closing fade over 200 ms.

```tsx
<Modal
  open={isOpen}
  title="Set profile picture"
  onClose={() => setIsOpen(false)}
  footer={<Button onClick={save}>Save</Button>}
>
  <MediaUpload mediaType="image" />
</Modal>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `open` | `boolean` | Required | Controls visibility and exit transition. |
| `title` | `ReactNode` | Required | Supplies the visible modal heading. |
| `description` | `ReactNode` | — | Adds supporting copy beneath the heading. |
| `hideHeader` | `boolean` | `false` | Visually hides the header and removes its spacing, retaining the accessible dialog name; useful for photo viewers. |
| `showCloseButton` | `boolean` | `false` | Shows an accessible top-right close button, even with a hidden header; uses the modal’s animated dismissal and respects `dismissDisabled`. |
| `onClose` | `() => void` | Required | Handles Close, Escape, and backdrop dismissal. |
| `onExited` | `() => void` | — | Runs after a controlled close finishes fading out. |
| `dismissDisabled` | `boolean` | `false` | Blocks dismissal while a save or delete is pending. |
| `children` | `ReactNode` | Required | Supplies the main modal content. |
| `footer` | `ReactNode \| ((requestClose: () => void) => ReactNode)` | — | Supplies the responsive action row; use the callback to animate footer dismissal before an owning parent unmounts. |
| `panelClassName` | `string` | — | Sets panel layout classes, including a wider maximum width when a form needs columns. |
| `contentClassName` | `string` | — | Sets layout classes on the content wrapper, such as scrolling inside a fixed-height panel. |

The modal traps Tab focus, locks background scrolling, restores the previously
focused element, and keeps itself mounted during the fade-out. Its overlay can
still scroll when modal content exceeds the viewport. Consumer `onKeyDown` and `onMouseDown`
handlers are composed before built-in behavior; calling `preventDefault()`
stops the corresponding built-in behavior.

Render `Modal` as a direct sibling of the page section so it does not inherit
layout constraints from a card or panel.

## 12. Toast

The visual component for one normalized notification. Tone selects its icon,
accent colors, and status urgency. A small `IconButton` dismisses it.

```tsx
<Toast alert={alert} onDismiss={dismissAlert} />
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `alert` | `ToastAlert` | Required | Supplies `id`, `message`, `tone`, `duration`, and optional `title`. |
| `onDismiss` | `(id: string) => void` | Required | Handles the dismiss action. |

Application features should not normally render `Toast` directly because doing
so bypasses the shared queue. Call `displayAlert(...)` instead.

## 13. ToastViewport and notification API

`ToastViewport` renders the queued notification stack. It subscribes to the
shared external store, returns nothing when the queue is empty, and is mounted
once by `App`. It has no props. Toasts fade out and collapse over 200 ms before
leaving the queue whether they expire automatically or are dismissed manually;
the visual animation is disabled when reduced motion is requested.

Application features should normally call `displayAlert(...)`:

```tsx
displayAlert('Photo selected');

displayAlert({
  title: 'Unable to save',
  message: 'Try again in a moment.',
  tone: 'error',
  duration: 8000,
});
```

### `displayAlert`

Accepts a message string or an `AlertOptions` object and returns the generated
toast ID.

| Option | Type | Default | Purpose |
| --- | --- | --- | --- |
| `message` | `string` | Required | Main notification copy. |
| `title` | `string` | — | Optional short heading. |
| `tone` | `info \| success \| warning \| error` | `info` | Selects icon, color, and urgency. |
| `duration` | `number` | `5000` | Auto-dismiss delay in milliseconds; `0` persists. |

`dismissAlert(id)` starts one toast's exit transition. `clearAlerts()` removes
every toast immediately and is primarily useful for session teardown and tests.

## 14. Stepper

A read-only indicator for an ordered flow. On small screens it shows the current
step and a progress bar; on wider screens it shows every numbered step. The
consumer owns navigation and passes a zero-based `currentStep` within `steps`.

```tsx
<Stepper
  steps={[{ label: "Details" }, { label: "Review" }]}
  currentStep={0}
  label="Form progress"
/>
```

| Prop          | Type                           | Purpose                                                 |
| ------------- | ------------------------------ | ------------------------------------------------------- |
| `steps`       | `readonly { label: string }[]` | Supplies ordered step labels.                           |
| `currentStep` | `number`                       | Selects the active step by zero-based index.            |
| `label`       | `string`                       | Names the progress navigation for assistive technology. |
| `className`   | `string`                       | Adds layout classes to the navigation wrapper.          |

## 15. Skeleton

A small decorative loading placeholder. Set its dimensions and shape through
`className`, and place a screen-reader loading label on its containing card.
The pulse stops automatically for reduced-motion preferences.

```tsx
<div role="status" aria-label="Loading flights">
  <Skeleton className="h-5 w-32" />
</div>
```

| Prop        | Type     | Purpose                                |
| ----------- | -------- | -------------------------------------- |
| `className` | `string` | Sets the placeholder's size and shape. |

## 16. ShareWithFriends

Uses the shared `Combobox` below with friend-query data, member exclusions,
and removable chips. Its existing selection API remains unchanged.

A controlled combobox with removable chips inside its outlined input surface.
Results appear in an anchored dropdown on focus or typing, rather than a
permanently visible list. Arrow keys navigate available friends, Enter toggles
selection, and Escape closes results without closing a containing modal.
Outside interaction or focus leaving also dismisses results. Selected chips
stay visible across searches; existing participants are disabled. The dropdown
includes loading, retry, and empty states. It loads the authenticated
user's friends through the shared friends query; consumers send invitations.

```tsx
<ShareWithFriends
  multiple
  selectedFriendIds={selectedFriendIds}
  onSelectionChange={setSelectedFriendIds}
/>
```

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `selectedFriendIds` | `readonly string[]` | Required | Supplies controlled selection. |
| `onSelectionChange` | `(ids: string[]) => void` | Required | Reports selected friend IDs. |
| `label` | `string` | `Search friends` | Supplies the search input's visible label. |
| `description` | `string` | — | Adds a question-mark popover beside the label. |
| `memberIds` | `readonly string[]` | `[]` | Disables existing participants. |
| `multiple` | `boolean` | `false` | Allows toggling multiple friends; preserves selection across searches. |
| `disabled` | `boolean` | `false` | Blocks interaction while saving. |
| `className` | `string` | — | Adds wrapper layout classes. |

Use `presentation="grid"` in trip-sharing dialogs for the searchable
`AvatarToggle` layout used by expense participant selection. It shows three
columns on mobile and four on desktop, keeps selections while searching, and
marks existing participants as unavailable. The default `presentation="combobox"`
retains the compact dropdown and chip layout for trip creation.

The optional `searchAction` slot places a control to the right of the grid search.
Active-trip invitations use it for shared access selection. Omit it for archived
trip sharing, which always grants read-only access.

## 17. Switch

An MD3-style switch with a 52×32px track, a growing thumb, a 48px touch
target, theme colors, keyboard focus, and reduced-motion support. It uses a
native checkbox with `role="switch"`, so native form behavior is preserved.

```tsx
<Switch label="Make this trip public" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />
```

`label` is the required accessible name. Native checkbox props (including
`id`, `name`, `checked`, `onChange`, and `disabled`) pass through. `className`
styles the wrapper. Pair an external visible label with the input's `id`.

## 18. InfoPopover

A question-mark disclosure for short supporting text. Use it alongside a
setting rather than hiding essential instructions or errors. The trigger
exposes its expanded state, and the popover closes on a second click, outside
interaction, focus leaving, or Escape. Escape does not dismiss a containing
modal and returns focus to the trigger.

```tsx
<InfoPopover label="About public trips">
  Any signed-in user can view a public trip.
</InfoPopover>
```

`label` names the trigger, `children` supplies the description, and `className`
styles the wrapper. Keep content non-interactive and brief.

## 19. Chip

A removable MD3 input chip for selections, following the
[Material chip guidance](https://m3.material.io/components/chips/specs).
The visual container is 32px tall with 8px corners, label typography, an
optional 24px avatar, and an 18px trailing remove icon. A 48px button target
provides keyboard access, focus indication, hover, and disabled states.
With `onRemove`, this component represents an existing removable selection.
For inclusion toggles, pass `selected` and `onToggle` instead of `onRemove`.
Selectable chips show only their label and optional avatar, expose `aria-pressed`,
and use primary fill when selected and a neutral fill when unselected. Both modes
retain the same touch target and keyboard behavior; existing removable uses keep their X.

```tsx
<Chip label="Alex" onRemove={removeAlex} />
```

| Prop | Type | Purpose |
| --- | --- | --- |
| `label` | `string` | Required visible selection name. |
| `avatar` | `ReactNode` | Optional decorative avatar. |
| `onRemove` | `() => void` | Required removal action. |
| `selected` | `boolean` | Current state for selectable chips; pair with `onToggle` instead of `onRemove`. |
| `onToggle` | `() => void` | Toggles inclusion without a trailing icon. |
| `removeLabel` | `string` | Accessible action name; defaults to `Remove ${label}`. |
| `disabled` | `boolean` | Blocks removal. |
| `className` | `string` | Adds button layout classes. |

Other native button attributes pass through. The entire chip removes the
selection on click, Enter, or Space; no nested buttons or checkboxes are used.

## 20. Combobox

A searchable option picker with controlled single or multiple selection. Its
filled, borderless input surface shares the TextField focus and error treatment. It accepts
`options` (`id`, `label`, optional `searchText`, `imageUrl`, `disabled`, and
`disabledReason`), `selectedIds`, and `onSelectionChange`. Selection only commits
an existing enabled option; typing does not create or change the selected value.

Use `multiple={false}` and `selectionDisplay="text"` for a single value such as
an expense payer. The selected label appears in the input; choosing another option
replaces it and closes the list. Escape, blur, or an outside press discard uncommitted
search text and restore the selected label. `required` prevents toggling off the
single selection. The default `selectionDisplay="chips"` supports removable selections
and `multiple` enables more than one selection.

`label`, `id`, `name`, `placeholder`, `error`, and `disabled` configure the field.
`loading`, `loadError`, `onRetry`, `emptyMessage`, and `noResultsMessage` cover
remote or empty options. Arrow keys navigate enabled results and Enter commits
the active option; Escape closes the list without closing a containing modal.
Feature code imports `Combobox` and `ComboboxOption` from the common barrel.

## 21. Avatar and AvatarToggle

`Avatar` displays a decorative circular profile image with a Lucide user fallback
when the photo is missing or fails to load. `imageUrl` accepts the profile URL;
`size="sm"` is 24px, `size="md"` is 40px, and `size="lg"` is 64px. `tone="secondary"` emphasizes a payer.
The surrounding username supplies the accessible name.

`AvatarToggle` is a controlled person selector with `label`, optional `imageUrl`,
`selected`, and `onToggle`. It displays a large avatar above a two-line username.
Selection adds a primary border and checkmark without changing the control size.
Native button props, including `disabled`, pass through. It exposes `aria-pressed`,
keeps the complete label accessible, and respects reduced motion.

Use `AvatarToggle` for a visual person grid; use `Chip` for compact inline
selections and `Combobox` for a single payer or dropdown selection.

```tsx
<AvatarToggle
  label={traveler.username}
  imageUrl={traveler.profile_picture}
  selected={selectedIds.includes(traveler.id)}
  onToggle={() => toggleTraveler(traveler.id)}
/>
```

## Shared control tokens

The barrel also exports `buttonVariants`, `controlSizes`, `ButtonVariant`, and
`ControlSize`. These are intended for reusable controls that must visually
align with `Button`, such as `IconButton`. Feature pages should use the existing
components instead of composing raw controls from these class maps.

| Token | Values |
| --- | --- |
| `buttonVariants` | `primary`, `secondary`, `outline`, `ghost`, `dangerGhost`, `danger` |
| `controlSizes` | `sm`, `md`, `lg` |
