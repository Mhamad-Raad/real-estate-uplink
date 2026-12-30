import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardUploads as source } from '../ckb/dashboard-uploads.ts';

export const dashboardUploads = {
  dashboardUploads: {
    photos: {
      heading: 'Add photos',
      hint: 'JPEG, PNG or WebP, at most {{megabytes}} MB each and {{files}} for a house. Each photo is checked first, then it joins the photos below.',
      pick: 'Choose photos',
    },
    agreement: {
      heading: 'Owner agreement',
      hint: 'A PDF, JPEG or PNG of at most {{megabytes}} MB. It is private: customers never see it.',
      pick: 'Choose the file',
      replace: 'Replace the agreement',
      none: 'There is no agreement yet. A house needs one before it is published.',
      ready: 'The agreement is saved.',
      open: 'Download the agreement',
      openFailed: 'The agreement did not open. Please try again.',
    },
    archived: 'This house is archived, so it takes no new files.',
    loadFailed: 'Sending files did not start. Check the connection and choose the files again.',
    dismiss: 'Hide',
    refused: 'These files were not added:',
    rows: {
      label: 'Files on their way',
      photo: 'Photo',
      document: 'Agreement',
      size: '{{megabytes}} MB',
      waiting: 'Waiting',
      sending: '{{percent}}% sent',
      processing: 'Being checked',
      replaced: 'An earlier agreement, no longer used',
      unfinished: 'Not finished. It is being sent from another window, or it stopped.',
      progress: 'Sending {{file}}',
      cancel: 'Cancel {{file}}',
      retry: 'Try {{file}} again',
      retryAll: 'Try all again',
      remove: 'Remove {{file}}',
      left: 'Files still being sent: {{files}}',
      allSent: 'All files are sent',
    },
    problems: {
      empty: 'The file is empty.',
      type_not_allowed:
        'Only JPEG, PNG and WebP photos can be sent. Change an iPhone HEIC photo to JPEG first.',
      document_type: 'Only a PDF, JPEG or PNG can be sent.',
      file_too_large: 'The file is larger than {{megabytes}} MB.',
      too_many_files: 'A house takes at most {{files}} photos.',
      too_many_documents:
        'A house keeps at most {{files}} agreement files. Remove an earlier one first.',
      listing_archived: 'This house is archived, so it takes no new files.',
      unreadable: 'The file could not be read. Choose it again.',
      duplicate: 'This file was already added.',
      signed_out: 'Your session ended. Sign in from another tab, then try again here.',
      offline: 'The connection was lost. Try again to go on where it stopped.',
      forbidden: 'You may not add files to this house.',
      failed: 'It was not sent. Please try again.',
    },
    failures: {
      type_not_allowed: 'The file is not the type it says it is.',
      upload_incomplete: 'The file did not arrive whole. Remove it and send it again.',
      image_unreadable: 'The image is damaged and cannot be opened.',
      image_too_large: 'The image has too many pixels. Make it smaller and send it again.',
      processing_failed: 'The check did not finish. Please try again.',
    },
    card: {
      actions: 'Options for photo {{number}}',
      makeCover: 'Make it the cover',
      remove: 'Remove the photo',
      removeTitle: 'Remove photo {{number}}?',
      removeBody: 'The photo is deleted for good.',
      removed: 'The photo was removed',
    },
    removeProblems: {
      photos_below_minimum:
        'A house on the market needs at least {{photos}} photos. Add another photo first.',
      agreement_in_use: 'The agreement in use cannot be removed, only replaced.',
      failed: 'It was not removed. Please try again.',
    },
    beingChecked: 'Photos still being checked: {{files}}. They count once they are ready.',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
