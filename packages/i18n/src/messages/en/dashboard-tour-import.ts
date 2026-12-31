import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardTourImport as source } from '../ckb/dashboard-tour-import.ts';

export const dashboardTourImport = {
  dashboardTourImport: {
    add: 'Add the tour',
    replace: 'A newer tour',
    open: 'Put in a newer folder',
    hint: 'Choose the output folder of the tour, the one with pano.xml in it. The browser may ask to upload every file; only the pictures of the rooms are sent.',
    replaceHint:
      'Room names and floors you wrote stay. Doors and start views come from the new folder, and info points are removed.',
    customersKeep: 'Customers keep the current tour until you publish the new one.',
    pick: 'Choose the folder',
    pickSame: 'Choose the same folder',
    drop: 'or drop the folder here',
    cannotPick:
      'This browser cannot choose a folder. Open this page on a computer, in Chrome, Edge, Firefox or Safari.',
    archived: 'This house is archived, so it takes no new tour.',
    problems: {
      no_tour: 'There is no pano.xml in this folder. Choose the output folder of Pano2VR.',
      several_tours: 'There is more than one tour in this folder. Choose the folder of one tour.',
      not_a_folder: 'Drop one folder, not files.',
      unreadable: 'The folder could not be read. Was it moved? Choose it again.',
      missing:
        'Files missing from the folder: {{files}}, for example {{example}}. Nothing was sent. Copy the whole folder, or export the tour again, then choose it again.',
      missing_more:
        'Files missing from the folder: {{files}}, for example {{example}}. Nothing more was sent. Copy the whole folder, or export the tour again, then choose it again.',
      too_large: 'The pictures of {{room}} are too large: at most {{megabytes}} MB for a room.',
      pano_xml_invalid: 'The pano.xml in this folder could not be read. Export the tour again.',
      too_many_rooms: 'This tour has too many rooms. A tour takes at most {{rooms}}.',
      too_many_doors: 'A room of this tour has too many doors. A room takes at most {{doors}}.',
      too_many_files: 'This tour has too many files. Export it with smaller pictures.',
      import_running:
        'Another tour is being added to this house. Choose its folder to go on, or stop it first.',
      signed_out: 'Your session ended. Sign in from another tab, then try again.',
      offline: 'There is no connection. Check it and try again.',
      forbidden: 'You may not add a tour to this house.',
      failed: 'That did not work. Please try again.',
    },
    stopped:
      'Not every room has arrived yet. Choose the same folder to go on; rooms that arrived are not sent again. They may also be on their way from another window.',
    keepOpen: 'Keep this page open until every room is sent.',
    canLeave: 'Every room has arrived and is being prepared. You can leave this page.',
    trouble: 'Rooms with a problem: {{rooms}}. See the list.',
    sent: 'Rooms that arrived: {{done}} of {{rooms}}',
    ready: 'Rooms ready: {{done}} of {{rooms}}',
    progress: 'Sending the tour',
    preparing: 'Preparing the tour',
    rooms: 'Rooms of the tour',
    states: {
      waiting: 'Waiting',
      sending: '{{percent}}% sent',
      preparing: 'Being prepared',
      ready: 'Ready',
      unsent: 'Not sent yet',
    },
    roomProblems: {
      unreadable: 'A picture of this room could not be read. Choose the folder again.',
      signed_out: 'Your session ended. Sign in from another tab, then try again.',
      offline: 'The connection was lost. It goes on when the connection is back, or try again.',
      forbidden: 'You may not send rooms to this house.',
      failed: 'It was not sent. Try again.',
    },
    failures: {
      damaged:
        'The pictures of this room are damaged or not complete. Send it again, or export the tour again.',
      too_small: 'The pictures of this room are too small. Export the tour in a higher quality.',
      too_large: 'The pictures of this room are too large. Export the tour with smaller ones.',
      not_finished: 'It was not finished. Try again.',
    },
    retry: 'Try {{room}} again',
    retryAll: 'Try all again',
    cancel: 'Stop adding',
    cancelTitle: 'Stop adding this tour?',
    cancelBody: 'The rooms that were sent are deleted. The current tour, if there is one, stays.',
    cancelConfirm: 'Stop it',
    keepOn: 'Go on',
    cancelFailed: 'It was not stopped. Please try again.',
    cancelled: 'Adding the tour was stopped',
    expired: 'The last folder was not finished within a day, so it was cleared. Choose it again.',
    finished: 'Every room is ready. Check the draft, then publish it.',
    leave: 'The tour is still being sent. Leave? You can go on later with the same folder.',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
