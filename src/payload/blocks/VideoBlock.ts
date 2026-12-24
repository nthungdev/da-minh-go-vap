import type { Block } from "payload";

const VideoBlock: Block = {
  slug: "videoBlock",
  labels: {
    singular: "Video",
    plural: "Videos",
  },
  interfaceName: "VideoBlock",
  fields: [
    {
      name: "video",
      type: "upload",
      relationTo: "media",
      required: true,
      filterOptions: { mimeType: { contains: "video/" } },
      admin: {
        description:
          "Video tự phát, lặp lại, không có tiếng và rộng bằng nội dung trang.",
      },
    },
    {
      name: "poster",
      type: "upload",
      relationTo: "media",
      label: "Ảnh chờ (poster)",
      filterOptions: { mimeType: { contains: "image/" } },
      admin: {
        description:
          "Ảnh hiển thị trước khi video tải xong. Nên dùng khung hình đầu tiên của video, cùng tỉ lệ với video.",
      },
    },
  ],
};

export default VideoBlock;
