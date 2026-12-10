import { getSharedMarkdownManager } from '../utils/md-singleton.ts';
import { createCopyCutHandler } from './handle-copy.ts';
import { createHandleDrop, createHandlePaste } from './handle-paste.ts';
import { createClipboardHtmlSerializer, createClipboardTextSerializer } from './serialize.ts';

export function buildClipboardState() {
  const mdManager = getSharedMarkdownManager();
  return {
    mdManager,
    text: createClipboardTextSerializer({ mdManager }),
    html: createClipboardHtmlSerializer({ mdManager }),
    paste: createHandlePaste({ mdManager }),
    copy: createCopyCutHandler({ mdManager }),
    drop: createHandleDrop({ mdManager }),
  };
}
