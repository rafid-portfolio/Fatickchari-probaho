import React from "react";

interface ChannelLogoProps {
  channelNameBn: string;
  compact?: boolean;
}

export const ChannelLogo: React.FC<ChannelLogoProps> = ({
  channelNameBn,
  compact = false,
}) => {
  return (
    <div className="inline-flex items-center justify-center select-none bg-white">
      <img
        src="/assets/aistudio/probaho_2effb39a.png"
        alt={channelNameBn}
        draggable={false}
        className={
          compact
            ? "h-[46px] sm:h-[52px] w-auto object-contain"
            : "h-[68px] sm:h-[82px] w-auto object-contain"
        }
      />
    </div>
  );
};
