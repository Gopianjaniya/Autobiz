import React from "react";
import { Link } from "react-router-dom";

export const BrandLogo = ({
  size = "md",
  showText = true,
  darkSurface = false,
  to = "/",
  className = "",
}) => {
  const sizeMap = {
    xs: showText ? "h-5 w-auto" : "h-6 w-6",
    sm: showText ? "h-8 w-auto" : "h-7 w-7",
    md: showText ? "h-9 w-auto" : "h-8 w-8",
    lg: showText ? "h-11 w-auto" : "h-10 w-10",
    xl: showText ? "h-14 w-auto" : "h-12 w-12",
  };

  const sizeClass = sizeMap[size] || sizeMap.md;

  // Dark-surface variant uses the transparent icon + live text, so it can glow.
  const iconSizeMap = {
    xs: "h-6 w-6",
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
    xl: "h-14 w-14",
  };
  const wordSizeMap = {
    xs: "text-[17px]",
    sm: "text-[21px]",
    md: "text-[24px]",
    lg: "text-[28px]",
    xl: "text-[32px]",
  };
  const iconSize = iconSizeMap[size] || iconSizeMap.md;
  const wordSize = wordSizeMap[size] || wordSizeMap.md;

  const content = (
    <div
      className={`inline-flex items-center select-none group ${className}`}
    >
      {darkSurface && showText ? (
        <div className="ab-brand-signature inline-flex items-center gap-2.5 transition-transform duration-200 group-hover:scale-[1.03]">
          <img
            src="/autobiz-icon.png?v=3"
            alt=""
            className={`${iconSize} object-contain shrink-0`}
          />
          <span
            className={`${wordSize} font-extrabold tracking-tight leading-none font-sans`}
          >
            <span className="ab-brand-auto">Auto</span>
            <span className="ab-brand-biz">Biz</span>
          </span>
        </div>
      ) : (
        <img
          src={showText ? "/autobiz-logo.png?v=3" : "/autobiz-icon.png?v=3"}
          alt="AutoBiz"
          className={`${sizeClass} object-contain shrink-0 transition-transform duration-200 group-hover:scale-[1.03]`}
        />
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="inline-flex items-center focus:outline-none" aria-label="AutoBiz home">
        {content}
      </Link>
    );
  }

  return content;
};

export default BrandLogo;
