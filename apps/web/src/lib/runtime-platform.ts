export const IS_WEB_LEARN = process.env.NEXT_PUBLIC_CHESSCITO_RUNTIME === "web-learn";
export const IS_LOCAL_LEARN = process.env.NEXT_PUBLIC_CHESSCITO_RUNTIME === "android" || IS_WEB_LEARN;
export const WEB_LEARN_PATH = "/training";
