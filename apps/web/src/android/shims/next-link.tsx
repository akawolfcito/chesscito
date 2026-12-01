import { forwardRef } from "react";
import { AndroidLink, type AndroidLinkProps } from "../navigation";

export default forwardRef<HTMLAnchorElement, AndroidLinkProps>(
  function NextLink(props, ref) {
    return <AndroidLink {...props} ref={ref} localize={false} />;
  },
);
