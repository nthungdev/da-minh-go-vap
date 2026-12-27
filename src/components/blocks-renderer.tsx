import { Suspense } from "react";
import BlockRenderer from "@/components/block-renderer";
import PostGroupSkeleton from "@/components/post-group-skeleton";
import type { BlockType } from "@/definitions";
import { resolvePostGroupLimit } from "@/utils/post-pagination";
import { shouldStreamBlock } from "@/utils/streaming";

function BlockFallback({ block }: { block: BlockType }) {
  if (block.blockType !== "postGroupBlock") return null;
  const limit = resolvePostGroupLimit({
    limit: block.limit,
    enablePagination: block.enablePagination,
    displayType: block.displayType,
  });
  return (
    <PostGroupSkeleton
      type={block.displayType}
      limit={limit}
      title={block.title}
      hidePostTitles={block.hidePostTitles}
    />
  );
}

function getBlockKey(block: BlockType, index: number): string {
  return block.id ?? `${block.blockType}-${index}`;
}

interface BlocksRendererProps {
  blocks: BlockType[];
  /** Set for the section that opens the page: its lead image loads at once. */
  isLeadSection?: boolean;
}

const BlocksRenderer = ({
  blocks,
  isLeadSection = false,
}: BlocksRendererProps) => {
  return (
    <div>
      {blocks.map((block, index) => {
        const key = getBlockKey(block, index);
        return shouldStreamBlock(block.blockType, index) ? (
          <Suspense key={key} fallback={<BlockFallback block={block} />}>
            <BlockRenderer block={block} />
          </Suspense>
        ) : (
          <BlockRenderer
            block={block}
            isLeadBlock={isLeadSection && index === 0}
            key={key}
          />
        );
      })}
    </div>
  );
};

export default BlocksRenderer;
