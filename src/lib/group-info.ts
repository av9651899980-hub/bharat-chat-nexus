export function canEditGroupInfo(isAdmin: boolean, onlyAdminsEdit: boolean) {
  return isAdmin || !onlyAdminsEdit;
}