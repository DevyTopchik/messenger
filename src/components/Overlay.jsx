import React from "react";
import { RxCross1 } from "react-icons/rx";
import "../assets/styles/Overlay.css";
import ProfileMenu from "./ProfileMenu";

const Overlay = ({ isOverlayOnn, setIsOverlayOnn }) => {
  return (
    <div
      className={`overlay ${isOverlayOnn ? "onn" : "off"}`}
      onClick={() => setIsOverlayOnn(false)}
    >
      <button
        type="button"
        className="overlay-close"
        aria-label="Закрыть"
        onClick={() => setIsOverlayOnn(false)}
      >
        <RxCross1 />
      </button>

      <ProfileMenu />
    </div>
  );
};

export default Overlay;
