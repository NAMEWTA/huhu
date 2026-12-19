import { toDesktopAssetHref } from '@inkeep/open-knowledge-core/utils/asset-href';
import { isExternalHref, resolveAssetProjectPath } from '@inkeep/open-knowledge-core/utils/link-targets';
import type { ImgHTMLAttributes } from 'react';
import { useEffect, useMemo, useState } from 'react';
import Zoom from 'react-medium-image-zoom';
import { LoadingImage } from '@/components/ui/loading-image';
import { useOptionalDocumentContext } from '../DocumentContext';
import { useImageTargetExistence } from './image-target-existence';

export interface ImageProps {
  src?: string;
  alt?: string;
  width?: number | string;
  height?: number | string;
  title?: string;
  loading?: 'eager' | 'lazy';
  srcset?: string;
  sizes?: string;
  decoding?: 'sync' | 'async' | 'auto';
  fetchpriority?: 'high' | 'low' | 'auto';
  crossorigin?: '' | 'anonymous' | 'use-credentials';
  referrerpolicy?: ImgHTMLAttributes<HTMLImageElement>['referrerPolicy'];
  literalSrc?: boolean;
}

function resolveLoading(loading: 'eager' | 'lazy' | undefined): 'eager' | 'lazy' {
  return loading ?? 'lazy';
}

function coerceDimension(value: number | string | undefined): number | string | undefined {
  if (typeof value !== 'string') return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : value;
}

export function BareImg(props: ImageProps) {
  const targetExistence = useImageTargetExistence(props.src);
  const inlineImages = useOptionalDocumentContext()?.inlineImages;
  const href = props.src?.trim();
  const hosted = inlineImages !== undefined && !!href && !isExternalHref(href) && !/^[?#]/.test(href);
  const path = hosted && !href.includes('\\')
    ? resolveAssetProjectPath(href, inlineImages.documentPath, { literal: props.literalSrc ?? false })
    : null;
  const request = useMemo(() => inlineImages && path ? { inlineImages, path } : null, [inlineImages, path]);
  const [result, setResult] = useState<{
    request: NonNullable<typeof request>;
    url?: string;
    error?: 'not-found' | 'undisplayable';
  }>();

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    void (async () => {
      try {
        const blob = await request.inlineImages.read(request.path, signal);
        if (signal.aborted) return;
        url = URL.createObjectURL(blob);
        setResult({ request, url });
      } catch (error) {
        if (signal.aborted) return;
        const code = (error as { code?: unknown } | null)?.code;
        setResult({ request, error: code === 'NOT_FOUND' ? 'not-found' : 'undisplayable' });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [request]);

  const current = result?.request === request ? result : undefined;
  const hostedSrc = current?.url ? current.url + (href?.match(/#.*$/)?.[0] ?? '') : undefined;
  return (
    <LoadingImage
      src={hosted ? hostedSrc : props.src && toDesktopAssetHref(props.src)}
      data-vault-path={hostedSrc ? request?.path : undefined}
      alt={props.alt ?? ''}
      width={coerceDimension(props.width)}
      height={coerceDimension(props.height)}
      title={props.title}
      loading={resolveLoading(props.loading)}
      srcSet={hosted ? undefined : props.srcset}
      sizes={props.sizes}
      decoding={props.decoding}
      fetchPriority={props.fetchpriority}
      crossOrigin={props.crossorigin}
      referrerPolicy={props.referrerpolicy}
      targetExistence={hosted ? 'unknown' : targetExistence}
      sourceLabel={hosted ? props.src : undefined}
      sourceError={hosted && !path ? 'undisplayable' : current?.error}
    />
  );
}

export function Image(props: ImageProps) {
  return (
    <Zoom classDialog="ok-root editor-ok-portal" wrapElement="span" zoomMargin={20} zoomImg={{ sizes: undefined }}>
      <BareImg {...props} />
    </Zoom>
  );
}
